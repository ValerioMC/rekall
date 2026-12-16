use rekall_core::preview::PreviewSession;
use rekall_kernel::{Id, Instant};

/// Console view of an active external-browser live preview proxy.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PreviewSessionView {
    pub id: Id,
    pub task_id: Id,
    pub project_id: Id,
    pub task_code: String,
    pub target_url: String,
    pub proxy_url: String,
    pub started_at: Instant,
    pub comments_sent: u64,
}

impl From<PreviewSession> for PreviewSessionView {
    fn from(session: PreviewSession) -> Self {
        Self {
            id: session.id,
            task_id: session.task_id,
            project_id: session.project_id,
            task_code: session.task_code,
            target_url: session.target_url,
            proxy_url: session.proxy_url,
            started_at: session.started_at,
            comments_sent: session.comments_sent,
        }
    }
}
