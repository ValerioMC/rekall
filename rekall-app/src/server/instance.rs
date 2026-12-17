use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use rekall_core::claude::UsageReader;
use rekall_core::connection::{TaskTrackerService, TrackerPictureService};
use rekall_core::picture::PictureStore;
use rekall_core::settings::SetupStatus;
use rekall_core::timeentry::IDLE_AFTER;
use rekall_core::vulnerability::{ScanSettingsService, VulnerabilityScanService};
use rekall_core::{Ctx, EventBus, Services};
use rekall_http::{ApiPorts, ApiState, StepEventStream};
use rekall_infra::antigravity::{AntigravityCli, AntigravityIntegration};
use rekall_infra::backup::{DatabaseBackupService, DatabaseLocation, DatabaseRestoreService};
use rekall_infra::bootstrap::registry::DatabaseRegistryStore;
use rekall_infra::bootstrap::DatabaseFolderRegistry;
use rekall_infra::chat::ChatSessionManager;
use rekall_infra::claude_models::CliClaudeModelReader;
use rekall_infra::codex::{CodexCli, CodexIntegration};
use rekall_infra::installer::{ClaudeCodeInstaller, GuardHookInstaller};
use rekall_infra::login_shell::LoginShellEnvironment;
use rekall_infra::picture::FolderPictureStore;
use rekall_infra::preview::LocalPreviewHost;
use rekall_infra::pty::PtyTerminalManager;
use rekall_infra::queue::{RunQueueRunner, RunQueueUsage};
use rekall_infra::resources::ClaudeResourceService;
use rekall_infra::restart::Restarter;
use rekall_infra::secret::protected_references;
use rekall_infra::tracker::TaskTrackerRunner;
use rekall_infra::transcript::{TranscriptFolder, TranscriptScanner};
use rekall_store::Database;
use tracing::warn;

use crate::config::AppConfig;

use super::instance_parts::{advisory_feed_of, assemble_router, check_runner_of, confluence_spaces_of, connection_probe_of, gitlab_namespaces_of, jira_issues_of, open_sessions, release_feed_of, secrets_of, start_queue, task_tracker_of, usage_of, voice_of, Sessions, Trackers};
use super::StartOptions;

/// How often open timers are checked against [`IDLE_AFTER`].
const IDLE_SWEEP_EVERY: Duration = Duration::from_secs(60);

/// When the first scheduled vulnerability scan runs after a start, and how often after that: soon
/// enough that a critical advisory published overnight is a warning by the morning, rarely enough to
/// stay inside GitHub's hourly allowance for requests without a token.
const VULNERABILITY_SCAN_AFTER: Duration = Duration::from_secs(5 * 60);
const VULNERABILITY_SCAN_EVERY: Duration = Duration::from_secs(6 * 60 * 60);

/// One start of the application on one database.
pub struct Instance {
    pub database: Database,
    pub services: Services,
    pub status: SetupStatus,
    pub(super) router: Router,
    api: ApiState,
    stream: Arc<StepEventStream>,
    terminals: Arc<PtyTerminalManager>,
    chats: Arc<ChatSessionManager>,
    preview_host: Arc<LocalPreviewHost>,
    usage: Arc<dyn UsageReader>,
    runner: RunQueueRunner,
    backups: DatabaseBackupService,
    login_shell: Arc<LoginShellEnvironment>,
    codex: Arc<CodexIntegration>,
    antigravity: Arc<AntigravityIntegration>,
    sweep_minutes: u64,
    idle_sweep: Mutex<Option<tokio::task::JoinHandle<()>>>,
    transcripts: Arc<TranscriptScanner>,
    transcript_scan_every: Duration,
    transcript_scan: Mutex<Option<tokio::task::JoinHandle<()>>>,
    vulnerability_scans: VulnerabilityScanService,
    vulnerability_scan: Mutex<Option<tokio::task::JoinHandle<()>>>,
}

impl Instance {
    pub fn build(
        config: &AppConfig,
        database: Database,
        status: SetupStatus,
        restarter: Restarter,
        served_port: u16,
        options: &StartOptions,
    ) -> Self {
        let events = EventBus::new();
        let mut ctx = Ctx::new(database.conn.clone(), events.clone());
        if let Some(clock) = &options.clock {
            ctx.clock = clock.clone();
        }
        let clock = ctx.clock.clone();
        let claude_config = &config.claude;
        let login_shell = LoginShellEnvironment::new(claude_config.shell.as_deref(), claude_config.shell_environment_timeout);
        let location = database.path.as_deref().and_then(DatabaseLocation::of);
        let pictures = Arc::new(FolderPictureStore::new(location.as_ref()));
        let services = Services::new(ctx.clone(), check_runner_of(options, &login_shell)).with_pictures_folder(pictures.folder());
        let secrets = secrets_of(config, options);
        let stream = Arc::new(StepEventStream::new(events.clone()));
        let tracker_port = task_tracker_of(options);
        let tracker_pictures = TrackerPictureService::new(ctx.clone(), pictures.clone(), tracker_port.clone());
        let task_tracker = TaskTrackerService::new(ctx.clone(), secrets.clone(), tracker_port, tracker_pictures.clone());
        TaskTrackerRunner::start(&events, task_tracker.clone());
        let scan_settings = ScanSettingsService::new(ctx.clone(), secrets.clone());
        let vulnerability_scans = VulnerabilityScanService::new(
            ctx.clone(),
            advisory_feed_of(options, &secrets),
            services.inventory.clone(),
            services.advisories.clone(),
            services.exposures.clone(),
            scan_settings.clone(),
        );
        let usage = usage_of(options, claude_config, &clock);
        let codex_cli = CodexCli::new(config.user_home.clone(), Arc::new(login_shell.clone()));
        let codex = Arc::new(CodexIntegration::new(codex_cli.clone(), config.mcp_endpoint(served_port)));
        let antigravity_cli = AntigravityCli::new(config.user_home.clone(), Arc::new(login_shell.clone()));
        let antigravity = Arc::new(AntigravityIntegration::new(antigravity_cli.clone(), config.mcp_endpoint(served_port)));
        let guard_executable = guard_program();
        let sessions = open_sessions(config, &ctx, &services, &secrets, &login_shell, served_port, pictures.folder());
        let preview_host = Arc::new(LocalPreviewHost::new(
            sessions.hosts.clone(),
            sessions.chats.clone(),
            sessions.pty_terminals.clone(),
            services.mockup_reviews.clone(),
            events.clone(),
            clock.clone(),
            location.as_ref().map(|location| location.folder.clone()),
        ));
        let services = services.with_preview_host(preview_host.clone());
        let mcp = rekall_mcp::McpController::new(rekall_mcp::tool_registry::all(&services));
        let trackers = Trackers { issues: task_tracker.clone(), pictures: tracker_pictures };
        let queue_usage = RunQueueUsage { claude_cli: sessions.cli.clone(), claude: usage.clone(), codex: codex.clone(), antigravity: antigravity.clone() };
        let queue = start_queue(config, &ctx, &events, &services, trackers, &sessions.hosts, queue_usage);
        let transcripts = TranscriptScanner::with_providers(
            TranscriptFolder::new(claude_config.transcripts_dir.clone()),
            services.token_usage.clone(),
            codex_cli.clone(),
            antigravity_cli.clone(),
            config.home.join("worktrees"),
        );
        let backups = DatabaseBackupService::new(
            database.conn.clone(),
            location,
            config.backup.enabled,
            config.backup.interval_hours,
            config.backup.keep,
            clock,
        );
        let Sessions { cli, broker, terminals, chats, pty_terminals, hosts } = sessions;
        let claude_models: Arc<dyn rekall_core::claude::ClaudeModelReader> = Arc::new(CliClaudeModelReader::new(cli.clone()));
        let voice = voice_of(
            options,
            config,
            super::instance_parts::VoiceDeps {
                antigravity_cli: antigravity_cli.clone(),
                codex_cli: codex_cli.clone(),
                codex_client: codex.clone(),
                claude_cli: cli,
                claude_models: claude_models.clone(),
                login_shell: &login_shell,
            },
        );
        let ports = ApiPorts {
            secrets: secrets.clone(),
            jira: jira_issues_of(options),
            confluence: confluence_spaces_of(options),
            gitlab: gitlab_namespaces_of(options),
            terminals: hosts,
            terminal_pipe: pty_terminals,
            chat_pipe: chats.clone(),
            queue_runner: Arc::new(queue.runner.clone()),
            usage: usage.clone(),
            codex: codex.clone(),
            antigravity: antigravity.clone(),
            claude_folder: Arc::new(ClaudeResourceService::new(claude_config.claude_home.clone())),
            claude_setup: Arc::new(ClaudeCodeInstaller::new(config.user_home.clone(), config.mcp_endpoint(served_port))),
            claude_models,
            claude_guard: Arc::new(GuardHookInstaller::claude(&claude_config.claude_home, guard_executable.clone())),
            codex_guard: Arc::new(GuardHookInstaller::codex(codex_cli, guard_executable.clone())),
            antigravity_guard: Arc::new(GuardHookInstaller::antigravity(antigravity_cli, guard_executable)),
            credential_desk: broker,
            connection_probe: connection_probe_of(options),
            backups: Arc::new(backups.clone()),
            restore: Arc::new(DatabaseRestoreService::new(backups.clone(), restarter.clone())),
            database_folders: Arc::new(DatabaseFolderRegistry::new(DatabaseRegistryStore::new(&config.home), config.user_home.clone())),
            restart: Arc::new(restarter),
            pictures,
            task_tracker: task_tracker.clone(),
            task_worktrees: queue.worktrees.clone(),
            protected_credential_references: protected_references(&config.home, &config.user_home),
            release_feed: config.update_check.enabled.then_some(release_feed_of(options, config)),
            voice,
        };
        let api = ApiState::new(services.clone(), stream.clone(), config.user_home.clone(), vulnerability_scans.clone(), scan_settings, ports);
        let router = assemble_router(config, api.clone(), mcp, database.conn.clone());

        Self {
            database,
            services,
            status,
            router,
            api,
            stream,
            terminals,
            chats,
            preview_host,
            usage,
            runner: queue.runner,
            backups,
            login_shell,
            codex,
            antigravity,
            sweep_minutes: claude_config.sweep_minutes,
            idle_sweep: Mutex::new(None),
            transcripts,
            transcript_scan_every: claude_config.transcript_scan_every,
            transcript_scan: Mutex::new(None),
            vulnerability_scans,
            vulnerability_scan: Mutex::new(None),
        }
    }

    pub fn router(&self) -> Router {
        self.router.clone()
    }

    /// `ApplicationReadyEvent`.
    pub fn ready(&self) {
        self.login_shell.warm();
        self.terminals.start_reaper(self.sweep_minutes);
        self.chats.start_reaper(self.sweep_minutes);
        self.backups.start_schedule();
        self.start_idle_sweep();
        *self.transcript_scan.lock().expect("never poisoned") = Some(self.transcripts.start(self.transcript_scan_every));
        self.start_vulnerability_scans();
        self.start_claude_command_update();
        self.start_provider_skill_updates();
    }

    fn start_claude_command_update(&self) {
        let update = self.api.claude_command_update.clone();
        tokio::spawn(async move { update.run_if_outdated().await });
    }

    fn start_provider_skill_updates(&self) {
        let codex = self.codex.clone();
        tokio::spawn(async move {
            if let Err(failure) = codex.refresh_skill_if_outdated().await {
                warn!(%failure, "Could not refresh the Codex Rekall skill");
            }
        });
        let antigravity = self.antigravity.clone();
        tokio::spawn(async move {
            if let Err(failure) = antigravity.refresh_skill_if_outdated().await {
                warn!(%failure, "Could not refresh the Antigravity Rekall skill");
            }
        });
    }

    fn start_vulnerability_scans(&self) {
        let scans = self.vulnerability_scans.clone();
        let handle = tokio::spawn(async move {
            let mut interval = tokio::time::interval_at(tokio::time::Instant::now() + VULNERABILITY_SCAN_AFTER, VULNERABILITY_SCAN_EVERY);
            loop {
                interval.tick().await;
                if let Err(failed) = scans.scan().await {
                    warn!(%failed, "The scheduled vulnerability scan failed");
                }
            }
        });
        *self.vulnerability_scan.lock().expect("never poisoned") = Some(handle);
    }

    fn start_idle_sweep(&self) {
        let time_entries = self.services.time_entries.clone();
        let handle = tokio::spawn(async move {
            let mut interval = tokio::time::interval_at(tokio::time::Instant::now() + IDLE_SWEEP_EVERY, IDLE_SWEEP_EVERY);
            loop {
                interval.tick().await;
                if let Err(failed) = time_entries.stop_idle(IDLE_AFTER).await {
                    warn!(%failed, "Stopping idle timers failed");
                }
            }
        });
        *self.idle_sweep.lock().expect("never poisoned") = Some(handle);
    }

    /// `ContextClosedEvent`: let go of everything that could hold the web server's shutdown.
    pub async fn close_hooks(&self) {
        self.runner.shutdown();
        self.usage.release_on_shutdown();
        self.stream.release_on_shutdown();
        self.terminals.shutdown().await;
        self.chats.shutdown().await;
        self.preview_host.shutdown().await;
        self.backups.stop_schedule();
        if let Some(sweep) = self.idle_sweep.lock().expect("never poisoned").take() {
            sweep.abort();
        }
        if let Some(scan) = self.transcript_scan.lock().expect("never poisoned").take() {
            scan.abort();
        }
        if let Some(scan) = self.vulnerability_scan.lock().expect("never poisoned").take() {
            scan.abort();
        }
        if let Err(failed) = self.services.time_entries.stop_all_on_shutdown().await {
            warn!(%failed, "Stopping open timers on shutdown failed");
        }
    }
}

/// The executable providers run for the guard hooks: this process's own, since both
/// `rekall-server` and the desktop app answer the `guard` subcommand.
fn guard_program() -> PathBuf {
    std::env::current_exe().unwrap_or_else(|failure| {
        tracing::warn!(%failure, "Could not find this executable, so the guard hooks will name rekall-server on the PATH");
        PathBuf::from("rekall-server")
    })
}

#[cfg(all(test, unix))]
#[path = "../../tests/unit/server/instance_tests.rs"]
mod tests;
