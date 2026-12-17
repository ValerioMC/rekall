use rekall_kernel::{Id, Instant};
use serde::{Deserialize, Serialize};

/// A task's published mockup in the external browser.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewSession {
    pub id: Id,
    pub task_id: Id,
    pub project_id: Id,
    pub task_code: String,
    pub browser_url: String,
    pub revision: Id,
    pub started_at: Instant,
    pub comments_sent: u64,
}
