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
    pub target_url: String,
    pub proxy_url: String,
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
            target_url: view.target_url,
            proxy_url: view.proxy_url,
            started_at: view.started_at,
            comments_sent: view.comments_sent,
        }
    }
}
