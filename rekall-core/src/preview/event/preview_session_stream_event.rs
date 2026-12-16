use rekall_kernel::Id;
use serde::Serialize;

use crate::events::StreamEvent;
use crate::preview::PreviewSession;

use super::PreviewStreamAction;

/// Announced on the SSE stream whenever a task's live preview starts, receives a comment, or stops.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewSessionStreamEvent {
    pub action: PreviewStreamAction,
    pub task_id: Id,
    pub project_id: Id,
    pub preview: Option<PreviewSession>,
}

impl StreamEvent for PreviewSessionStreamEvent {
    const FRAME: &'static str = "preview-session";
}
