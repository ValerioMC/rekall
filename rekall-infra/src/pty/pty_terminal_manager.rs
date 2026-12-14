//! Every live terminal: opened on a task or a project, attached to by panes, written to, resized, closed, and
//! swept when idle. The process inside each is `pty_process`'s; the command it runs is
//! `terminal_command`'s.

use std::collections::HashMap;
use std::io::Write;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::TimeDelta;
use portable_pty::CommandBuilder;
use rekall_kernel::{Id, Instant, RekallError, Result};
use rekall_core::claude::{TerminalLaunch, TerminalLaunchService, SessionProvider, TerminalOpening, TerminalTarget};
use tokio::sync::broadcast;
use tracing::info;

use crate::config::ClaudeConfig;

use super::terminal_command::terminal_command;
use super::pty_process::{kick_resize, spawn_terminal};
use super::terminal::Terminal;
use rekall_core::claude::{TerminalEnded, TerminalListener as Listener, TerminalMode, TerminalView};
use crate::session::{require_folder, spawn_idle_sweep, SessionOptions, EndedBus, SessionLauncher, WorkMarker};

const MAX_DIMENSION: i64 = 1000;

pub struct PtyTerminalManager {
    launch_service: TerminalLaunchService,
    launcher: SessionLauncher,
    marker: WorkMarker,
    ended: EndedBus,
    max_live: usize,
    idle_minutes: u64,
    scrollback_bytes: usize,
    live: Mutex<HashMap<Id, Arc<Terminal>>>,
    /// Serialises the cap check and registration so two fast opens cannot both slip past the cap.
    spawn_gate: tokio::sync::Mutex<()>,
    next_listener: AtomicU64,
    stopped: AtomicBool,
}

impl PtyTerminalManager {
    pub fn new(
        launch_service: TerminalLaunchService,
        launcher: SessionLauncher,
        marker: WorkMarker,
        config: &ClaudeConfig,
    ) -> Arc<Self> {
        Arc::new(Self {
            launch_service,
            launcher,
            marker,
            ended: EndedBus::new(),
            max_live: config.max_sessions,
            idle_minutes: config.idle_minutes,
            scrollback_bytes: config.scrollback_bytes,
            live: Mutex::new(HashMap::new()),
            spawn_gate: tokio::sync::Mutex::new(()),
            next_listener: AtomicU64::new(0),
            stopped: AtomicBool::new(false),
        })
    }

    /// Every end of every terminal, for the run queue.
    pub fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded> {
        self.ended.subscribe()
    }

    /// Sweep idle terminals every `sweep_minutes`.
    pub fn start_reaper(self: &Arc<Self>, sweep_minutes: u64) {
        let every = Duration::from_secs(sweep_minutes.max(1) * 60);
        spawn_idle_sweep(self, every, |manager: Arc<Self>| async move {
            if manager.stopped.load(Ordering::SeqCst) {
                return false;
            }
            manager.sweep_idle().await;
            true
        });
    }

    fn live_map(&self) -> std::sync::MutexGuard<'_, HashMap<Id, Arc<Terminal>>> {
        self.live.lock().expect("never poisoned")
    }

    // ---------------------------------------------------------------- commands

    /// Starts a PTY on this target, its `/rk` line typed first, or types the line into the
    /// terminal already live there. A missing folder or CLI conflicts.
    pub async fn open(self: &Arc<Self>, opening: TerminalOpening) -> Result<TerminalView> {
        self.open_in_directory(opening, None).await
    }

    pub(super) async fn open_in_directory(
        self: &Arc<Self>,
        opening: TerminalOpening,
        working_dir: Option<&str>,
    ) -> Result<TerminalView> {
        let TerminalOpening { target, provider, skip_permissions, ref model, ref effort, ref mode, .. } = opening;
        let launch = self.launch_service.resolve(target).await?;

        let _gate = self.spawn_gate.lock().await;
        if working_dir.is_some_and(|expected| expected != launch.working_dir) {
            return Err(RekallError::conflict("The interrupted work directory has changed."));
        }
        let prompt = mode.bootstrap(provider, &launch.anchors);
        if let Some(existing) = self.live_terminal_on(target) {
            if working_dir.is_some() {
                return Err(RekallError::conflict("Another session opened on the task during handoff."));
            }
            if existing.provider != provider {
                return Err(RekallError::conflict(format!(
                    "This {} session is already open. Close it before opening one in {}.",
                    existing.provider.label(),
                    provider.label(),
                )));
            }
            if opening.continues_live_discussion(&existing.view())? {
                return Ok(existing.view());
            }
            self.write(existing.id, format!("{prompt}\r").as_bytes())?;
            if mode.follows_steps() {
                existing.given_work.store(true, Ordering::SeqCst);
            }
            return Ok(existing.view());
        }

        let directory = require_folder(&launch)?;
        let mut options = match provider {
            SessionProvider::Claude => SessionOptions::chosen(skip_permissions, model.as_deref(), effort.as_deref()),
            SessionProvider::Codex => SessionOptions::codex(skip_permissions, model.as_deref(), effort.as_deref())?,
            SessionProvider::Antigravity => SessionOptions::antigravity(skip_permissions, model.as_deref())?,
        };
        let binary = self.launcher.require_terminal_cli(provider).await?;
        let id = Id::random();
        let environment = self.launcher.environment(id, &launch, mode, &mut options).await?;
        let command = terminal_command(&binary, &options, &prompt, environment, directory);

        let terminal = match self.register(id, launch.clone(), mode.clone(), options, command).await {
            Ok(terminal) => terminal,
            Err(refused) => {
                self.launcher.release(id);
                return Err(refused);
            }
        };

        if mode.marks_running_in_terminal() {
            self.marker.mark_review_running(launch.task_id).await;
        }
        info!(terminal_id = %id, %mode, anchors = %launch.anchors, working_dir = %launch.working_dir, "Opened terminal");
        Ok(terminal.view())
    }

    /// Starts and records a process while the caller holds the spawn gate.
    async fn register(
        self: &Arc<Self>,
        id: Id,
        launch: TerminalLaunch,
        mode: TerminalMode,
        options: SessionOptions,
        command: CommandBuilder,
    ) -> Result<Arc<Terminal>> {
        if self.live_map().len() >= self.max_live {
            return Err(RekallError::conflict(format!(
                "Rekall is already running {} terminals. Close one before opening another.",
                self.max_live
            )));
        }
        let runtime = tokio::runtime::Handle::current();
        let manager = Arc::downgrade(self);
        let on_exit = move || {
            if let Some(manager) = manager.upgrade() {
                runtime.spawn(async move { manager.on_exit(id).await });
            }
        };
        let provider = options.provider;
        let terminal = spawn_terminal(id, launch, mode, options, command, self.scrollback_bytes, on_exit)
            .map_err(|failed| RekallError::conflict(format!("Could not start {}: {failed}", provider.label())))?;
        self.live_map().insert(id, terminal.clone());
        Ok(terminal)
    }

    /// Ends a terminal that has claimed the last step of its session and opens another on the
    /// same task with the same choices, or on `provider` when it differs, so the next step starts
    /// from a clean context. Only a terminal working a task's steps can be renewed.
    pub async fn renew_session(self: &Arc<Self>, id: Id, provider: Option<SessionProvider>) -> Result<TerminalView> {
        let terminal = self.require(id)?;
        if !terminal.given_work.load(Ordering::SeqCst) {
            return Err(RekallError::illegal("Only a terminal working a task's steps starts a new session."));
        }
        let view = terminal.view();
        self.close(id, "The next step opens a new session.").await;
        self.open(TerminalOpening::renewing(&view, terminal.launch.target(), provider)).await
    }

    /// Attach a pane: replay the scrollback, then follow live output. A closed terminal is a
    /// conflict. The backlog can land mid-redraw of a full-screen app, and a pane switching to a
    /// live session sends the size the PTY already has, so the PTY is wobbled a row and back.
    pub fn attach(&self, id: Id, listener: Arc<dyn Listener>) -> Result<(TerminalView, u64)> {
        let terminal = self.require(id)?;
        // Subscribe before replaying: a chunk arriving in the gap is drawn twice, not dropped.
        let token = self.next_listener.fetch_add(1, Ordering::SeqCst);
        terminal.listeners.lock().expect("never poisoned").push((token, listener.clone()));
        let backlog = terminal.scrollback.lock().expect("never poisoned").snapshot();
        if !backlog.is_empty() {
            listener.output(&backlog);
            kick_resize(terminal.clone());
        }
        Ok((terminal.view(), token))
    }

    pub fn detach(&self, id: Id, token: u64) {
        if let Some(terminal) = self.live_map().get(&id) {
            terminal.listeners.lock().expect("never poisoned").retain(|(t, _)| *t != token);
        }
    }

    /// Feed raw bytes to the terminal's stdin. A dead PTY is a conflict.
    pub fn write(&self, id: Id, data: &[u8]) -> Result<()> {
        let terminal = self.require(id)?;
        {
            let mut writer = terminal.writer.lock().expect("never poisoned");
            if !terminal.alive() {
                return Err(RekallError::conflict("This terminal has closed."));
            }
            if writer.write_all(data).and_then(|_| writer.flush()).is_err() {
                return Err(RekallError::conflict("This terminal is no longer accepting input."));
            }
        }
        *terminal.last_activity_at.lock().expect("never poisoned") = Instant::now();
        Ok(())
    }

    /// Tell the PTY its new window size. Out-of-range values are clamped; a failure is logged.
    /// The size it already has is skipped: it raises no SIGWINCH, and mid-kick it would cut the
    /// shrink short before claude saw it.
    pub fn resize(&self, id: Id, columns: i64, rows: i64) {
        let Some(terminal) = self.live_map().get(&id).cloned() else { return };
        let columns = columns.clamp(1, MAX_DIMENSION) as u16;
        let rows = rows.clamp(1, MAX_DIMENSION) as u16;
        let mut size = terminal.size.lock().expect("never poisoned");
        if *size == (columns, rows) {
            return;
        }
        if terminal.apply_win_size(columns, rows) {
            *size = (columns, rows);
        }
    }

    /// Stop a terminal now: SIGTERM, a short grace, then SIGKILL. Idempotent.
    pub async fn close(&self, id: Id, reason: &str) -> Option<TerminalView> {
        let _gate = self.spawn_gate.lock().await;
        let terminal = self.live_map().remove(&id)?;
        terminal.closing.store(true, Ordering::SeqCst);
        terminal.destroy();
        if !terminal.wait_for(Duration::from_secs(2)).await {
            terminal.destroy_forcibly();
        }
        terminal.notify_ended(terminal.safe_exit_value(), reason);
        self.launcher.release(id);
        self.release_work(&terminal).await;
        self.announce_ended(&terminal);
        info!(terminal_id = %id, %reason, "Closed terminal");
        Some(terminal.view())
    }

    pub(super) async fn close_for_handoff(&self, id: Id, reason: &str) -> Result<Option<TerminalView>> {
        let _gate = self.spawn_gate.lock().await;
        let Some(terminal) = self.live_map().get(&id).cloned() else { return Ok(None) };
        terminal.closing.store(true, Ordering::SeqCst);
        if !terminal.stop_for_handoff(Duration::from_secs(2)).await {
            return Err(RekallError::conflict("Could not verify that the outgoing terminal stopped."));
        }
        self.marker.release_interrupted_work(terminal.launch.task_id).await?;
        self.live_map().remove(&id);
        terminal.notify_ended(terminal.safe_exit_value(), reason);
        self.launcher.release(id);
        self.announce_ended(&terminal);
        Ok(Some(terminal.view()))
    }

    pub fn list(&self) -> Vec<TerminalView> {
        let mut views: Vec<TerminalView> = self.live_map().values().map(|t| t.view()).collect();
        views.sort_by_key(|v| v.started_at);
        views
    }

    pub fn get(&self, id: Id) -> Option<TerminalView> {
        self.live_map().get(&id).map(|t| t.view())
    }

    pub fn live_count(&self) -> usize {
        self.live_map().len()
    }

    /// True while some live terminal is on this task, whoever opened it.
    pub fn has_live_terminal_for(&self, task_id: Id) -> bool {
        self.live_terminal_on(TerminalTarget::Task(task_id)).is_some_and(|t| t.alive())
    }

    /// The live terminal working this task's steps, if one is.
    pub fn work_terminal_for(&self, task_id: Id) -> Option<TerminalView> {
        self.live_terminal_on(TerminalTarget::Task(task_id))
            .filter(|terminal| terminal.alive() && terminal.given_work.load(Ordering::SeqCst))
            .map(|terminal| terminal.view())
    }

    /// Kill every PTY and close its socket as the application closes. Idempotent.
    pub async fn shutdown(&self) {
        self.stopped.store(true, Ordering::SeqCst);
        let terminals: Vec<Arc<Terminal>> = self.live_map().drain().map(|(_, t)| t).collect();
        for terminal in &terminals {
            terminal.closing.store(true, Ordering::SeqCst);
            terminal.destroy();
        }
        for terminal in &terminals {
            if !terminal.wait_for(Duration::from_secs(1)).await {
                terminal.destroy_forcibly();
            }
            let code = if terminal.alive() { 0 } else { terminal.safe_exit_value() };
            terminal.notify_ended(code, "The app was shutting down.");
            self.launcher.release(terminal.id);
            self.release_work(terminal).await;
            self.announce_ended(terminal);
        }
    }

    // ---------------------------------------------------------------- helpers

    async fn on_exit(&self, id: Id) {
        let _gate = self.spawn_gate.lock().await;
        let Some(terminal) = self.live_map().remove(&id) else { return };
        let code = terminal.safe_exit_value();
        let detail = if code == 0 {
            "The terminal ended.".to_string()
        } else {
            let executable = match terminal.provider {
                SessionProvider::Claude => "claude",
                SessionProvider::Codex => "codex",
                SessionProvider::Antigravity => "agy",
            };
            format!("{executable} exited with code {code}")
        };
        terminal.notify_ended(code, &detail);
        self.launcher.release(id);
        self.release_work(&terminal).await;
        self.announce_ended(&terminal);
        info!(terminal_id = %id, code, "Terminal exited");
    }

    async fn release_work(&self, terminal: &Terminal) {
        let given_work = terminal.given_work.load(Ordering::SeqCst);
        if given_work {
            self.marker.release_running_steps(terminal.launch.task_id).await;
        }
        if given_work || terminal.mode.marks_running_in_terminal() {
            self.marker.release_review_and_thread(terminal.launch.task_id).await;
        }
    }

    fn announce_ended(&self, terminal: &Terminal) {
        self.ended.announce(terminal.id, terminal.launch.task_id);
    }

    async fn sweep_idle(&self) {
        let cutoff = Instant::now().minus(TimeDelta::minutes(self.idle_minutes as i64));
        let idle: Vec<Id> = self
            .live_map()
            .values()
            .filter(|t| t.last_activity_at.lock().expect("never poisoned").is_before(&cutoff))
            .map(|t| t.id)
            .collect();
        for id in idle {
            self.close(id, &format!("Closed after {} minutes with no activity.", self.idle_minutes)).await;
        }
    }

    fn require(&self, id: Id) -> Result<Arc<Terminal>> {
        self.live_map()
            .get(&id)
            .cloned()
            .ok_or_else(|| RekallError::conflict("This terminal has closed. Open a new one to keep going."))
    }

    fn live_terminal_on(&self, target: TerminalTarget) -> Option<Arc<Terminal>> {
        self.live_map().values().find(|t| t.launch.target() == target).cloned()
    }
}

#[cfg(test)]
#[path = "../../tests/unit/pty/pty_terminal_manager_tests.rs"]
mod tests;
