use rekall_kernel::Id;
use serde::Serialize;

/// Emitted when a project's proposed changes or read tasks change, so an open console reads them
/// again.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeStreamEvent {
    pub project_id: Id,
}

impl crate::StreamEvent for KnowledgeStreamEvent {
    const FRAME: &'static str = "knowledge";
}
