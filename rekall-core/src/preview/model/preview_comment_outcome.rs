use rekall_kernel::Id;
use serde::{Deserialize, Serialize};

use crate::claude::SessionKind;

/// Result of dispatching a preview comment into the task's live session.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewCommentOutcome {
    pub session_id: Id,
    pub session_kind: SessionKind,
    pub comments_sent: u64,
}
