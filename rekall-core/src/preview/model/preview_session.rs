use rekall_kernel::{Id, Instant};
use serde::{Deserialize, Serialize};

/// One live external-browser preview proxy bound to a task's local dev server.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewSession {
    pub id: Id,
    pub task_id: Id,
    pub project_id: Id,
    pub task_code: String,
    pub target_url: String,
    pub proxy_url: String,
    pub started_at: Instant,
    pub comments_sent: u64,
}
