use async_trait::async_trait;
use rekall_kernel::{Id, Result};
use tokio::sync::broadcast;

use crate::claude::{SessionProvider, TerminalEnded, TerminalOpening, TerminalQuota, TerminalView};

/// The live `claude` sessions: opened on a task or project, listed, closed, and renewed.
#[async_trait]
pub trait TerminalHost: Send + Sync {
    async fn open(&self, opening: TerminalOpening) -> Result<TerminalView>;

    fn list(&self) -> Vec<TerminalView>;

    fn get(&self, id: Id) -> Option<TerminalView>;

    /// The session as it was when it closed, or none when no session has that id.
    async fn close(&self, id: Id, reason: &str) -> Option<TerminalView>;

    /// Confirms process shutdown and release of its work before a queue handoff may start.
    async fn close_for_handoff(&self, _id: Id, _reason: &str) -> Result<Option<TerminalView>> {
        Err(rekall_kernel::RekallError::conflict("This session host cannot verify a queue handoff."))
    }

    async fn open_for_handoff(&self, _opening: TerminalOpening, _working_dir: &str) -> Result<TerminalView> {
        Err(rekall_kernel::RekallError::conflict("This session host cannot verify the handoff directory."))
    }

    /// Every end of every session, however it came.
    fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded>;

    fn subscribe_quota(&self) -> Option<broadcast::Receiver<TerminalQuota>> {
        None
    }

    fn pending_quota(&self, _id: Id) -> Option<TerminalQuota> {
        None
    }

    fn usage_model(&self, id: Id) -> Option<String> {
        self.get(id)?.model
    }

    /// True while some live session is on this task, whoever opened it.
    fn has_live_for(&self, task_id: Id) -> bool;

    /// The live session working this task's steps, if one is.
    fn work_session_for(&self, task_id: Id) -> Option<TerminalView>;

    /// Ends a session that claimed the last step of its group and opens another on the same task
    /// with the same choices, or on `provider` when it differs: that provider's account-default
    /// model and effort, the permission stance kept. Only a session working a task's steps can be renewed.
    async fn renew(&self, id: Id, provider: Option<SessionProvider>) -> Result<TerminalView>;
}
