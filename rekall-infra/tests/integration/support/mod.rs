//! What the terminal and run-queue tests share: a fresh database, a project whose folder exists,
//! and a stand-in `claude` that echoes its arguments and input instead of starting a TUI.

#![allow(dead_code)]

use std::collections::HashMap;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use rekall_infra::session::SessionLauncher;
use rekall_infra::cli::{ClaudeCli, EnvironmentSource};
use rekall_infra::antigravity::{AntigravityCli, AntigravityIntegration};
use rekall_infra::codex::{CodexCli, CodexIntegration};
use rekall_infra::connection::CredentialBroker;
use rekall_core::claude::TerminalListener;
use rekall_infra::pty::PtyTerminalManager;
use rekall_infra::session::WorkMarker;
use rekall_infra::ClaudeConfig;
use rekall_kernel::{Id, Instant};
use rekall_store::{company, project, task, task_step, ProjectStatus, TaskStepState};
use rekall_store::Database;
use rekall_core::connection::{ConnectionAccessService, InMemorySecretStore};
use rekall_core::telemetry::TelemetrySettingsService;
use rekall_core::{Ctx, EventBus, Services};
use sea_orm::{ActiveModelTrait, IntoActiveModel};
use tempfile::TempDir;

/// Prints its arguments, then echoes each line it reads; `exit` ends it with code 3, `size`
/// prints the PTY's rows and columns.
pub const STUB_CLAUDE: &str = r#"#!/bin/sh
echo "ARGS:$*"
echo "OTEL:${OTEL_EXPORTER_OTLP_ENDPOINT:-none}:${OTEL_RESOURCE_ATTRIBUTES:-none}"
while IFS= read -r line; do
  if [ "$line" = "exit" ]; then
    echo "BYE"
    exit 3
  fi
  if [ "$line" = "size" ]; then
    echo "SIZE:$(stty size)"
    continue
  fi
  echo "GOT:$line"
done
"#;

pub struct FixedEnvironment;

#[async_trait::async_trait]
impl EnvironmentSource for FixedEnvironment {
    async fn current(&self) -> HashMap<String, String> {
        HashMap::from([("PATH".to_string(), "/usr/bin:/bin".to_string())])
    }
}

pub struct World {
    pub database: Database,
    pub services: Services,
    pub events: EventBus,
    pub folder: TempDir,
    pub home: TempDir,
    pub claude: PathBuf,
    pub secrets: Arc<InMemorySecretStore>,
}

pub async fn world() -> World {
    let database = rekall_store::open_temporary().await.unwrap();
    let events = EventBus::new();
    let services = Services::new(Ctx::new(database.conn.clone(), events.clone()), std::sync::Arc::new(rekall_core::check::ScriptedCheckRunner::new()));
    let folder = tempfile::tempdir().unwrap();
    let home = tempfile::tempdir().unwrap();
    let claude = home.path().join("stub-claude");
    std::fs::write(&claude, STUB_CLAUDE).unwrap();
    std::fs::set_permissions(&claude, std::fs::Permissions::from_mode(0o755)).unwrap();
    World { database, services, events, folder, home, claude, secrets: Arc::new(InMemorySecretStore::new()) }
}

impl World {
    pub fn claude_cli(&self) -> ClaudeCli {
        ClaudeCli::new(self.claude.to_str(), self.home.path().to_path_buf(), Arc::new(FixedEnvironment))
    }

    pub fn install_codex(&self, script: &str) {
        self.install_cli("codex", script);
    }

    pub fn install_antigravity(&self, script: &str) {
        self.install_cli("agy", script);
    }

    fn install_cli(&self, name: &str, script: &str) {
        let home_bin = self.home.path().join(".local/bin");
        std::fs::create_dir_all(&home_bin).unwrap();
        let binary = home_bin.join(name);
        std::fs::write(&binary, script).unwrap();
        std::fs::set_permissions(&binary, std::fs::Permissions::from_mode(0o755)).unwrap();
    }

    pub fn codex(&self) -> Arc<CodexIntegration> {
        let cli = CodexCli::new(self.home.path().to_path_buf(), Arc::new(FixedEnvironment));
        Arc::new(CodexIntegration::new(cli, "http://127.0.0.1:0/mcp".into()))
    }

    pub fn antigravity(&self) -> Arc<AntigravityIntegration> {
        let cli = AntigravityCli::new(self.home.path().to_path_buf(), Arc::new(FixedEnvironment));
        Arc::new(AntigravityIntegration::new(cli, "http://127.0.0.1:0/mcp".into()))
    }

    /// A worktree service over a scripted git, with its folders under this world's `home`.
    pub fn worktrees(&self) -> (rekall_core::worktree::TaskWorktreeService, Arc<rekall_core::worktree::ScriptedWorktreeHost>) {
        let host = Arc::new(rekall_core::worktree::ScriptedWorktreeHost::new());
        let layout = rekall_core::worktree::WorktreeLayout::new(self.home.path().join("worktrees"));
        (rekall_core::worktree::TaskWorktreeService::new(self.services.ctx.clone(), host.clone(), layout), host)
    }

    /// A pull request service over a scripted git and a scripted host: no project of these tests turns the flow on.
    pub fn pull_requests(&self) -> rekall_core::worktree::TaskPullRequestService {
        self.pull_requests_over(Arc::new(rekall_core::worktree::ScriptedWorktreeHost::new()), Arc::new(rekall_core::connection::ScriptedPullRequestHost::new()))
    }

    pub fn pull_requests_over(
        &self,
        git: Arc<dyn rekall_core::worktree::WorktreeHost>,
        host: Arc<rekall_core::connection::ScriptedPullRequestHost>,
    ) -> rekall_core::worktree::TaskPullRequestService {
        let ctx = self.services.ctx.clone();
        let port = Arc::new(rekall_core::connection::ScriptedTaskTracker::new());
        let pictures = rekall_core::connection::TrackerPictureService::new(ctx.clone(), Arc::new(rekall_core::picture::InMemoryPictureStore::new()), port.clone());
        let tracker = rekall_core::connection::TaskTrackerService::new(ctx.clone(), self.secrets.clone(), port, pictures.clone());
        let layout = rekall_core::worktree::WorktreeLayout::new(self.home.path().join("worktrees"));
        rekall_core::worktree::TaskPullRequestService::new(ctx, tracker, pictures, git, host, layout)
    }

    /// Turns the pull request flow on for `project`, with a GitHub task manager whose credential is stored.
    pub async fn run_pull_request_flow(&self, project: &project::Model) {
        use rekall_core::connection::{Secret, SecretStore};
        use rekall_store::{external_connection, project_connection, ConnectionKind};
        let now = Instant::now();
        let mut connection = external_connection::Model::new("github".into(), "GitHub".into(), ConnectionKind::Github, Some("https://github.com".into()), now);
        connection.secret_set_at = Some(now);
        connection.clone().into_active_model().insert(self.db()).await.unwrap();
        let mut binding = project_connection::Model::new(project.id, connection.id, "github".into(), Some("acme/app".into()), now);
        binding.task_manager = true;
        binding.clone().into_active_model().insert(self.db()).await.unwrap();
        self.secrets.put(&connection.secret_ref, &Secret::new("token")).unwrap();
        let mut flowing = project.clone().into_active_model();
        flowing.pull_request_flow = sea_orm::Set(true);
        flowing.main_branch = sea_orm::Set(Some("main".into()));
        flowing.update(self.db()).await.unwrap();
    }

    pub fn db(&self) -> &sea_orm::DatabaseConnection {
        &self.database.conn
    }

    /// A broker whose helpers ask `endpoint`, over this world's in-memory credential store.
    pub fn broker(&self, endpoint: &str) -> Arc<CredentialBroker> {
        Arc::new(CredentialBroker::new(
            self.secrets.clone(),
            ConnectionAccessService::new(self.services.ctx.clone()),
            endpoint.to_string(),
            self.home.path().join("terminal-credentials"),
        ))
    }

    /// The tracing settings over this world's database and credential store.
    pub fn telemetry(&self) -> TelemetrySettingsService {
        TelemetrySettingsService::new(self.services.ctx.clone(), self.secrets.clone())
    }

    pub fn work_marker(&self) -> WorkMarker {
        WorkMarker::new(self.services.steps.clone(), self.services.review.clone(), self.services.step_snapshots.clone(), self.services.feedback.clone())
    }

    pub fn terminals(&self, max_sessions: usize) -> Arc<PtyTerminalManager> {
        self.terminals_with(max_sessions, self.broker("http://127.0.0.1:0"))
    }

    pub fn terminals_with(&self, max_sessions: usize, broker: Arc<CredentialBroker>) -> Arc<PtyTerminalManager> {
        let config = ClaudeConfig { max_sessions, home: self.home.path().to_path_buf(), ..ClaudeConfig::default() };
        let cli = self.claude_cli();
        PtyTerminalManager::new(
            self.services.terminal_launch.clone(),
            SessionLauncher::new(cli, broker, self.telemetry()),
            self.work_marker(),
            &config,
        )
    }

    pub async fn project(&self, label: &str, folder: Option<&Path>) -> project::Model {
        let now = Instant::now();
        let company = company::Model { id: Id::random(), name: format!("Company {label}"), description: None, created_at: now, updated_at: now };
        company.clone().into_active_model().insert(self.db()).await.unwrap();
        let project = project::Model {
            id: Id::random(),
            label: label.into(),
            title: label.into(),
            status: ProjectStatus::Active,
            icon: "folder".into(),
            description: None,
            blueprint_markdown: None,
            repo_folder: folder.map(|f| f.to_string_lossy().into_owned()),
            auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: label[..2].to_ascii_uppercase(),
            company_id: company.id,
            created_at: now,
            updated_at: now,
        };
        project.clone().into_active_model().insert(self.db()).await.unwrap();
        project
    }

    pub async fn task(&self, project: &project::Model, label: &str) -> task::Model {
        let mut task = task::Model::new(label.into(), format!("Title of {label}"), project.id, Instant::now());
        rekall_store::repository::task::assign_next_code(self.db(), &mut task, project).await.unwrap();
        task.label = label.into();
        task.clone().into_active_model().insert(self.db()).await.unwrap();
        task
    }

    pub async fn step(&self, task: &task::Model, title: &str, position: i32, state: TaskStepState) -> task_step::Model {
        let mut step = task_step::Model::new(task.id, title.into(), position, Instant::now());
        step.state = state;
        step.clone().into_active_model().insert(self.db()).await.unwrap();
        step
    }

    pub async fn step_state(&self, task: &task::Model, step: &task_step::Model) -> TaskStepState {
        let steps = self.services.steps.find_by_task(task.id).await.unwrap();
        steps.into_iter().find(|s| s.id == step.id).unwrap().state
    }
}

/// Collects what a terminal prints and how it ended.
#[derive(Default)]
pub struct Recorder {
    pub output: Mutex<Vec<u8>>,
    pub ended: Mutex<Option<(i32, String)>>,
}

impl Recorder {
    pub fn text(&self) -> String {
        String::from_utf8_lossy(&self.output.lock().unwrap()).into_owned()
    }
}

impl TerminalListener for Recorder {
    fn output(&self, data: &[u8]) {
        self.output.lock().unwrap().extend_from_slice(data);
    }

    fn ended(&self, exit_code: i32, detail: &str) {
        *self.ended.lock().unwrap() = Some((exit_code, detail.to_string()));
    }
}

/// Poll `condition` every 20ms for up to five seconds.
pub async fn eventually<F, Fut>(what: &str, mut condition: F)
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = bool>,
{
    let deadline = tokio::time::Instant::now() + Duration::from_secs(5);
    while tokio::time::Instant::now() < deadline {
        if condition().await {
            return;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    panic!("timed out waiting for {what}");
}
