use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, Weak};
use std::time::Duration;

use async_trait::async_trait;
use chrono::TimeDelta;
use rekall_core::chat::{ChatAttachment, ChatBody, ChatListener, ChatPipe};
use rekall_core::EventBus;
use rekall_core::claude::{SessionProvider, TerminalEnded, TerminalHost, TerminalLaunch, TerminalLaunchService, TerminalMode, TerminalOpening, TerminalQuota, TerminalTarget, TerminalView};
use rekall_kernel::{Id, Instant, RekallError, Result};
use tokio::process::Command;
use tokio::sync::{broadcast, mpsc};
use tracing::{info, warn};

use super::chat_command::chat_command;
use super::chat_process::{spawn_antigravity_process, spawn_chat_process, spawn_codex_process};
use super::chat_session::ChatSession;
use crate::config::ClaudeConfig;
use crate::session::{require_folder, spawn_idle_sweep, SessionOptions, EndedBus, SessionLauncher, WorkMarker};

const CLOSE_GRACE: Duration = Duration::from_secs(2);
const SHUTDOWN_GRACE: Duration = Duration::from_secs(1);

pub struct ChatSessionManager {
    me: Weak<Self>,
    launch_service: TerminalLaunchService,
    launcher: SessionLauncher,
    marker: WorkMarker,
    ended: EndedBus,
    max_live: usize,
    idle_minutes: u64,
    backlog_bytes: usize,
    events: EventBus,
    live: Mutex<HashMap<Id, Arc<ChatSession>>>,
    /// Serializes lookup and registration so simultaneous opens share the same session and cap.
    spawn_gate: tokio::sync::Mutex<()>,
    next_listener: AtomicU64,
    stopped: AtomicBool,
}

impl ChatSessionManager {
    /// The journal of each session keeps `config.scrollback_bytes` of serialised events, the way
    /// a terminal keeps that many bytes of output. Each session announces its state changes on `events`.
    pub fn new(
        launch_service: TerminalLaunchService,
        launcher: SessionLauncher,
        marker: WorkMarker,
        config: &ClaudeConfig,
        events: EventBus,
    ) -> Arc<Self> {
        Arc::new_cyclic(|me| Self {
            me: me.clone(),
            launch_service,
            launcher,
            marker,
            ended: EndedBus::new(),
            max_live: config.max_sessions,
            idle_minutes: config.idle_minutes,
            backlog_bytes: config.scrollback_bytes,
            events,
            live: Mutex::new(HashMap::new()),
            spawn_gate: tokio::sync::Mutex::new(()),
            next_listener: AtomicU64::new(0),
            stopped: AtomicBool::new(false),
        })
    }

    /// Sweep idle sessions every `sweep_minutes`.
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

    /// Closes every session with no activity for `idle-minutes`, except one waiting on a permission
    /// prompt: that one is waiting on a person, and closing it would fail the work it is on.
    pub async fn sweep_idle(&self) {
        let cutoff = Instant::now().minus(TimeDelta::minutes(self.idle_minutes as i64));
        let idle: Vec<Id> = self
            .live_map()
            .values()
            .filter(|session| !session.awaiting_permission())
            .filter(|session| session.last_activity_at.lock().expect("never poisoned").is_before(&cutoff))
            .map(|session| session.id)
            .collect();
        for id in idle {
            self.close_session(id, &format!("Closed after {} minutes with no activity.", self.idle_minutes)).await;
        }
    }

    /// Stops every session as the application closes. Idempotent.
    pub async fn shutdown(&self) {
        self.stopped.store(true, Ordering::SeqCst);
        let sessions: Vec<Arc<ChatSession>> = self.live_map().drain().map(|(_, session)| session).collect();
        for session in &sessions {
            session.closing.store(true, Ordering::SeqCst);
            session.process.terminate();
        }
        for session in &sessions {
            if !session.process.wait_for(SHUTDOWN_GRACE).await {
                session.process.kill();
                session.process.wait_for(SHUTDOWN_GRACE).await;
            }
            self.finish(session, "The app was shutting down.").await;
        }
    }

    pub fn live_count(&self) -> usize {
        self.live_map().len()
    }

    fn live_map(&self) -> MutexGuard<'_, HashMap<Id, Arc<ChatSession>>> {
        self.live.lock().expect("never poisoned")
    }

    fn require(&self, id: Id) -> Result<Arc<ChatSession>> {
        self.live_map()
            .get(&id)
            .cloned()
            .ok_or_else(|| RekallError::conflict("This chat session has closed. Open a new one to keep going."))
    }

    fn live_session_on(&self, target: TerminalTarget) -> Option<Arc<ChatSession>> {
        self.live_map().values().find(|session| session.launch.target() == target).cloned()
    }

    #[allow(clippy::too_many_arguments)]
    async fn register(
        &self,
        id: Id,
        launch: TerminalLaunch,
        mode: TerminalMode,
        options: SessionOptions,
        command: Command,
        first_line: &str,
    ) -> Result<Arc<ChatSession>> {
        let (process, events) = match options.provider {
            SessionProvider::Claude => spawn_chat_process(id, command, first_line)?,
            SessionProvider::Codex => spawn_codex_process(id, command, &options, Path::new(&launch.working_dir), first_line).await?,
            SessionProvider::Antigravity => spawn_antigravity_process(id, command, &options, Path::new(&launch.working_dir), first_line).await?,
        };
        if mode.follows_steps() {
            self.marker.mark_review_running(launch.task_id).await;
        }
        let session = Arc::new(ChatSession::new(id, launch, mode, options, process, self.backlog_bytes, self.events.clone()));
        session.publish(ChatBody::UserMessage { text: first_line.to_string() });
        self.live_map().insert(id, session.clone());
        tokio::spawn(follow_process(self.me.clone(), session.clone(), events));
        Ok(session)
    }

    async fn open_in_directory(&self, opening: TerminalOpening, working_dir: Option<&str>) -> Result<TerminalView> {
        let _gate = self.spawn_gate.lock().await;
        let TerminalOpening { target, provider, skip_permissions, ref model, ref effort, ref mode, .. } = opening;
        let launch = self.launch_service.resolve(target).await?;
        if working_dir.is_some_and(|expected| expected != launch.working_dir) {
            return Err(RekallError::conflict("The interrupted work directory has changed."));
        }
        let first_line = mode.bootstrap(provider, &launch.anchors);

        if let Some(existing) = self.live_session_on(target) {
            if working_dir.is_some() {
                return Err(RekallError::conflict("Another session opened on the task during handoff."));
            }
            opening.kind_for_live_session(&existing.view())?;
            if opening.continues_live_discussion(&existing.view())? {
                return Ok(existing.view());
            }
            existing.say(&first_line)?;
            if mode.follows_steps() {
                existing.given_work.store(true, Ordering::SeqCst);
            }
            return Ok(existing.view());
        }

        let directory = require_folder(&launch)?;
        if self.live_map().len() >= self.max_live {
            return Err(RekallError::conflict(format!(
                "Rekall is already running {} chat sessions. Close one before opening another.",
                self.max_live
            )));
        }
        let binary = self.launcher.require_terminal_cli(provider).await?;
        let mut options = match provider {
            SessionProvider::Claude => SessionOptions::chosen(skip_permissions, model.as_deref(), effort.as_deref()),
            SessionProvider::Codex => SessionOptions::codex(skip_permissions, model.as_deref(), effort.as_deref())?,
            SessionProvider::Antigravity => SessionOptions::antigravity(skip_permissions, model.as_deref())?,
        };
        let id = Id::random();
        let environment = self.launcher.environment(id, &launch, mode, &mut options).await?;
        let command = chat_command(&binary, &options, environment, directory);

        let session = match self.register(id, launch.clone(), mode.clone(), options, command, &first_line).await {
            Ok(session) => session,
            Err(refused) => {
                self.launcher.release(id);
                return Err(refused);
            }
        };

        info!(terminal_id = %id, provider = provider.label(), %mode, anchors = %launch.anchors, working_dir = %launch.working_dir, "Opened chat session");
        Ok(session.view())
    }

    async fn close_session(&self, id: Id, reason: &str) -> Option<TerminalView> {
        let _gate = self.spawn_gate.lock().await;
        let session = self.live_map().remove(&id)?;
        session.closing.store(true, Ordering::SeqCst);
        session.process.terminate();
        if !session.process.wait_for(CLOSE_GRACE).await {
            session.process.kill();
            session.process.wait_for(CLOSE_GRACE).await;
        }
        self.finish(&session, reason).await;
        info!(terminal_id = %id, %reason, "Closed chat session");
        Some(session.view())
    }

    async fn stop_for_handoff(&self, id: Id, reason: &str) -> Result<Option<TerminalView>> {
        let _gate = self.spawn_gate.lock().await;
        let Some(session) = self.live_map().get(&id).cloned() else { return Ok(None) };
        if !session.begin_handoff() {
            return Ok(None);
        }
        if !session.process.stop_for_handoff(CLOSE_GRACE).await {
            return Err(RekallError::conflict("Could not verify that the outgoing chat process stopped."));
        }
        self.marker.release_interrupted_work(session.launch.task_id).await?;
        self.live_map().remove(&id);
        session.end(session.process.exit_code().unwrap_or(-1), reason);
        self.launcher.release(id);
        self.ended.announce(id, session.launch.task_id);
        Ok(Some(session.view()))
    }

    async fn on_exit(&self, id: Id) {
        let _gate = self.spawn_gate.lock().await;
        let Some(session) = self.live_map().remove(&id) else { return };
        let code = session.process.exit_code().unwrap_or(-1);
        let provider = match session.provider {
            SessionProvider::Claude => "claude",
            SessionProvider::Codex => "Codex",
            SessionProvider::Antigravity => "Antigravity",
        };
        let detail = if code == 0 { "The chat session ended.".to_string() } else { format!("{provider} exited with code {code}") };
        if let Some(quota) = session.quota().filter(|_| session.given_work.load(Ordering::Acquire)) {
            self.finish_quota_exit(&session, quota, &detail).await;
        } else {
            self.finish(&session, &detail).await;
        }
        info!(terminal_id = %id, code, "Chat session exited");
    }

    async fn finish_quota_exit(&self, session: &Arc<ChatSession>, quota: TerminalQuota, detail: &str) {
        session.end(session.process.exit_code().unwrap_or(-1), detail);
        self.launcher.release(session.id);
        let released = if session.process.finish_handoff(CLOSE_GRACE).await {
            self.marker.release_interrupted_work(session.launch.task_id).await
        } else {
            Err(RekallError::conflict("Could not verify that the outgoing chat process stopped."))
        };
        let quota = match released {
            Ok(()) => Some(quota),
            Err(failure) => {
                warn!(%failure, terminal_id = %session.id, "Chat quota exit could not release work for a handoff");
                None
            }
        };
        self.ended.announce_ended(TerminalEnded { terminal_id: session.id, task_id: session.launch.task_id, quota });
    }

    async fn finish(&self, session: &Arc<ChatSession>, detail: &str) {
        session.end(session.process.exit_code().unwrap_or(-1), detail);
        self.launcher.release(session.id);
        self.release_work(session).await;
        self.ended.announce(session.id, session.launch.task_id);
    }

    async fn release_work(&self, session: &ChatSession) {
        if session.given_work.load(Ordering::SeqCst) {
            self.marker.release_running_steps(session.launch.task_id).await;
            self.marker.release_review_and_thread(session.launch.task_id).await;
        }
    }
}

/// Feeds the process's events to its journal, then ends the session once the process is gone.
async fn follow_process(manager: Weak<ChatSessionManager>, session: Arc<ChatSession>, mut events: mpsc::Receiver<ChatBody>) {
    while let Some(body) = events.recv().await {
        match body {
            ChatBody::QuotaExceeded { resets_at } => {
                if let (Some(manager), Some(quota)) = (manager.upgrade(), session.record_quota(resets_at)) {
                    manager.ended.announce_quota(quota);
                }
            }
            other => { session.publish(other); }
        }
    }
    if !session.process.wait_for(CLOSE_GRACE).await {
        session.process.kill();
        session.process.wait_for(CLOSE_GRACE).await;
    }
    if let Some(manager) = manager.upgrade() {
        manager.on_exit(session.id).await;
    }
}

#[async_trait]
impl TerminalHost for ChatSessionManager {
    async fn open(&self, opening: TerminalOpening) -> Result<TerminalView> {
        self.open_in_directory(opening, None).await
    }

    async fn open_for_handoff(&self, opening: TerminalOpening, working_dir: &str) -> Result<TerminalView> {
        self.open_in_directory(opening, Some(working_dir)).await
    }

    async fn close_for_handoff(&self, id: Id, reason: &str) -> Result<Option<TerminalView>> {
        self.stop_for_handoff(id, reason).await
    }

    fn list(&self) -> Vec<TerminalView> {
        let mut views: Vec<TerminalView> = self.live_map().values().map(|session| session.view()).collect();
        views.sort_by_key(|view| view.started_at);
        views
    }

    fn get(&self, id: Id) -> Option<TerminalView> {
        self.live_map().get(&id).map(|session| session.view())
    }

    async fn close(&self, id: Id, reason: &str) -> Option<TerminalView> {
        self.close_session(id, reason).await
    }

    fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded> {
        self.ended.subscribe()
    }

    fn subscribe_quota(&self) -> Option<broadcast::Receiver<TerminalQuota>> {
        Some(self.ended.subscribe_quota())
    }

    fn pending_quota(&self, id: Id) -> Option<TerminalQuota> {
        self.live_map().get(&id)?.quota()
    }

    fn usage_model(&self, id: Id) -> Option<String> {
        self.live_map().get(&id)?.usage_model()
    }

    fn has_live_for(&self, task_id: Id) -> bool {
        self.live_session_on(TerminalTarget::Task(task_id)).is_some_and(|session| session.alive())
    }

    fn work_session_for(&self, task_id: Id) -> Option<TerminalView> {
        self.live_session_on(TerminalTarget::Task(task_id))
            .filter(|session| session.alive() && session.given_work.load(Ordering::SeqCst))
            .map(|session| session.view())
    }

    async fn renew(&self, id: Id, provider: Option<SessionProvider>) -> Result<TerminalView> {
        let session = self.require(id)?;
        if !session.given_work.load(Ordering::SeqCst) {
            return Err(RekallError::illegal("Only a chat session working a task's steps starts a new session."));
        }
        let view = session.view();
        self.close_session(id, "The next step opens a new session.").await;
        self.open(TerminalOpening::renewing(&view, session.launch.target(), provider)).await
    }
}

impl ChatPipe for ChatSessionManager {
    /// Replays the journal after `after_seq`, then follows live. A closed session is a conflict.
    fn attach(&self, id: Id, listener: Arc<dyn ChatListener>, after_seq: u64) -> Result<ChatAttachment> {
        let session = self.require(id)?;
        let token = self.next_listener.fetch_add(1, Ordering::SeqCst);
        let backlog = session.attach(token, listener, after_seq);
        Ok(ChatAttachment { view: session.view(), backlog, token })
    }

    fn detach(&self, id: Id, token: u64) {
        if let Some(session) = self.live_map().get(&id) {
            session.detach(token);
        }
    }

    fn send(&self, id: Id, text: &str) -> Result<()> {
        self.require(id)?.say(text)
    }

    fn interrupt(&self, id: Id) -> Result<()> {
        let session = self.require(id)?;
        session.process.interrupt()?;
        session.touch();
        Ok(())
    }

    fn answer_permission(&self, id: Id, request_id: &str, allow: bool) -> Result<()> {
        self.require(id)?.answer_permission(request_id, allow)
    }
}
