use std::sync::Arc;

use async_trait::async_trait;
use rekall_core::claude::{planning_session_for_queue, SessionKind, SessionProvider, TerminalEnded, TerminalHost, TerminalLaunchService, TerminalOpening, TerminalQuota, TerminalTarget, TerminalView};
use rekall_kernel::{Id, RekallError, Result};
use tokio::sync::{broadcast, Mutex};
use tracing::warn;

use super::EndedBus;

/// The terminal host and the chat host as the one `TerminalHost` the queue, the relay and the console
/// reach. An opening goes to the host of its kind, every other call to the host that holds the
/// session, and the cap on live sessions counts both kinds together.
pub struct SessionHosts {
    terminals: Arc<dyn TerminalHost>,
    chats: Arc<dyn TerminalHost>,
    max_sessions: usize,
    ended: Arc<EndedBus>,
    opening_gate: Mutex<()>,
    work_provider: Option<TerminalLaunchService>,
}

impl SessionHosts {
    /// Starts forwarding both hosts' ends onto one bus, so it must run inside the runtime.
    pub fn start(terminals: Arc<dyn TerminalHost>, chats: Arc<dyn TerminalHost>, max_sessions: usize) -> Self {
        let ended = Arc::new(EndedBus::new());
        forward_ends(terminals.subscribe_ended(), ended.clone());
        forward_ends(chats.subscribe_ended(), ended.clone());
        if let Some(quota) = chats.subscribe_quota() {
            forward_quota(quota, ended.clone());
        }
        Self { terminals, chats, max_sessions, ended, opening_gate: Mutex::new(()), work_provider: None }
    }

    pub fn with_work_provider(mut self, launches: TerminalLaunchService) -> Self {
        self.work_provider = Some(launches);
        self
    }

    async fn remember_work_provider(&self, session: &TerminalView) {
        let (Some(service), Some(task_id)) = (&self.work_provider, session.task_id) else { return };
        if let Err(failure) = service.remember_work_provider(task_id, session.provider).await {
            warn!(%failure, %task_id, "Could not remember the task's work provider");
        }
    }

    async fn require_work_directory(&self, opening: &TerminalOpening) -> Result<()> {
        let Some(service) = &self.work_provider else { return Ok(()) };
        let Some(existing) = self.list().into_iter().find(|view| view.live && view.target() == opening.target) else { return Ok(()) };
        let launch = service.resolve(opening.target).await?;
        if existing.working_dir != launch.working_dir {
            return Err(RekallError::conflict("This session is open outside the task worktree. Close it to run in the task worktree."));
        }
        Ok(())
    }

    fn host_of_kind(&self, kind: SessionKind) -> &Arc<dyn TerminalHost> {
        match kind {
            SessionKind::Terminal => &self.terminals,
            SessionKind::Chat => &self.chats,
        }
    }

    fn host_holding(&self, id: Id) -> Option<&Arc<dyn TerminalHost>> {
        [&self.terminals, &self.chats].into_iter().find(|host| host.get(id).is_some())
    }

    fn resolve_kind(&self, opening: &TerminalOpening) -> Result<SessionKind> {
        let live: Vec<_> = self.list().into_iter().filter(|view| view.live).collect();
        if let Some(existing) = live.iter().find(|view| view.target() == opening.target) {
            return opening.kind_for_live_session(existing);
        }
        if live.len() < self.max_sessions {
            return Ok(opening.kind);
        }
        Err(RekallError::conflict(format!(
            "Rekall is already running {} terminals. Close one before opening another.",
            self.max_sessions
        )))
    }
}

fn forward_ends(mut ends: broadcast::Receiver<TerminalEnded>, bus: Arc<EndedBus>) {
    tokio::spawn(async move {
        loop {
            match ends.recv().await {
                Ok(ended) => bus.announce_ended(ended),
                Err(broadcast::error::RecvError::Lagged(skipped)) => warn!(skipped, "Session ends were missed by the merged bus"),
                Err(broadcast::error::RecvError::Closed) => break,
            }
        }
    });
}

fn forward_quota(mut quota: broadcast::Receiver<TerminalQuota>, bus: Arc<EndedBus>) {
    tokio::spawn(async move {
        loop {
            match quota.recv().await {
                Ok(quota) => bus.announce_quota(quota),
                Err(broadcast::error::RecvError::Lagged(skipped)) => warn!(skipped, "Quota signals were missed by the merged bus"),
                Err(broadcast::error::RecvError::Closed) => break,
            }
        }
    });
}

#[async_trait]
impl TerminalHost for SessionHosts {
    async fn open(&self, mut opening: TerminalOpening) -> Result<TerminalView> {
        let _gate = self.opening_gate.lock().await;
        opening.kind = self.resolve_kind(&opening)?;
        let is_work = opening.mode.follows_steps();
        if is_work {
            self.require_work_directory(&opening).await?;
        }
        let session = self.host_of_kind(opening.kind).open(opening).await?;
        if is_work {
            self.remember_work_provider(&session).await;
        }
        Ok(session)
    }

    fn list(&self) -> Vec<TerminalView> {
        let mut views = self.terminals.list();
        views.extend(self.chats.list());
        views.sort_by_key(|view| view.started_at);
        views
    }

    fn get(&self, id: Id) -> Option<TerminalView> {
        self.terminals.get(id).or_else(|| self.chats.get(id))
    }

    async fn close(&self, id: Id, reason: &str) -> Option<TerminalView> {
        self.host_holding(id)?.close(id, reason).await
    }

    async fn close_for_handoff(&self, id: Id, reason: &str) -> Result<Option<TerminalView>> {
        let _gate = self.opening_gate.lock().await;
        let Some(host) = self.host_holding(id) else { return Ok(None) };
        host.close_for_handoff(id, reason).await
    }

    async fn close_planning_session(
        &self,
        task_id: Id,
        expected_session_id: Id,
        reason: &str,
    ) -> Result<Option<TerminalView>> {
        let _gate = self.opening_gate.lock().await;
        let current = self.list();
        let Some(selected) = planning_session_for_queue(&current, task_id, expected_session_id)? else {
            return Ok(None);
        };
        let closed = self.host_of_kind(selected.kind).close_for_handoff(selected.id, reason).await?;
        let target = TerminalTarget::Task(task_id);
        if self.list().into_iter().any(|view| view.live && view.target() == target) {
            return Err(RekallError::conflict("Could not verify that the planning session closed."));
        }
        Ok(closed)
    }

    async fn open_for_handoff(&self, opening: TerminalOpening, working_dir: &str) -> Result<TerminalView> {
        let _gate = self.opening_gate.lock().await;
        if self.list().iter().any(|session| session.target() == opening.target) {
            return Err(RekallError::conflict("Another session opened on the task during handoff."));
        }
        self.resolve_kind(&opening)?;
        let session = self.host_of_kind(opening.kind).open_for_handoff(opening, working_dir).await?;
        self.remember_work_provider(&session).await;
        Ok(session)
    }
    fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded> {
        self.ended.subscribe()
    }

    fn subscribe_quota(&self) -> Option<broadcast::Receiver<TerminalQuota>> {
        Some(self.ended.subscribe_quota())
    }

    fn pending_quota(&self, id: Id) -> Option<TerminalQuota> {
        self.host_holding(id)?.pending_quota(id)
    }

    fn usage_model(&self, id: Id) -> Option<String> {
        self.host_holding(id)?.usage_model(id)
    }

    fn has_live_for(&self, task_id: Id) -> bool {
        self.terminals.has_live_for(task_id) || self.chats.has_live_for(task_id)
    }

    fn work_session_for(&self, task_id: Id) -> Option<TerminalView> {
        self.terminals.work_session_for(task_id).or_else(|| self.chats.work_session_for(task_id))
    }

    async fn renew(&self, id: Id, provider: Option<SessionProvider>) -> Result<TerminalView> {
        let _gate = self.opening_gate.lock().await;
        let Some(host) = self.host_holding(id) else {
            return Err(RekallError::conflict(format!("No session {id} is live to renew.")));
        };
        let renewed = host.renew(id, provider).await?;
        self.remember_work_provider(&renewed).await;
        Ok(renewed)
    }
}

#[cfg(test)]
#[path = "../../tests/unit/session/session_hosts_tests.rs"]
mod tests;
