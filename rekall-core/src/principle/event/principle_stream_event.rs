use rekall_kernel::Id;
use serde::Serialize;

/// Emitted when principles change. It names the project whose own principles or choice changed,
/// and no project when the shared library did.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleStreamEvent {
    pub project_id: Option<Id>,
}

impl crate::StreamEvent for PrincipleStreamEvent {
    const FRAME: &'static str = "principle";
}
