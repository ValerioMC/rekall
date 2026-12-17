use rekall_console::preview::PreviewSessionView;
use rekall_kernel::{Id, Instant};
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewSessionResponse {
    pub id: Id,
    pub task_id: Id,
    pub project_id: Id,
    pub task_code: String,
    pub browser_url: String,
    pub revision: Id,
    pub started_at: Instant,
    pub comments_sent: u64,
}

impl From<PreviewSessionView> for PreviewSessionResponse {
    fn from(view: PreviewSessionView) -> Self {
        Self {
            id: view.id,
            task_id: view.task_id,
            project_id: view.project_id,
            task_code: view.task_code,
            browser_url: view.browser_url,
            revision: view.revision,
            started_at: view.started_at,
            comments_sent: view.comments_sent,
        }
    }
}
