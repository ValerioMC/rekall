use rekall_core::preview::PreviewSession;
use rekall_kernel::{Id, Instant};

/// Console view of a published mockup.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PreviewSessionView {
    pub id: Id,
    pub task_id: Id,
    pub project_id: Id,
    pub task_code: String,
    pub browser_url: String,
    pub revision: Id,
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
            browser_url: session.browser_url,
            revision: session.revision,
            started_at: session.started_at,
            comments_sent: session.comments_sent,
        }
    }
}
