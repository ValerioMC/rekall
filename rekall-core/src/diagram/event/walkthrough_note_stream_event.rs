use rekall_kernel::Id;
use serde::Serialize;

/// Emitted when a note on a walkthrough step is written or removed, so an open console reloads
/// that diagram's notes.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WalkthroughNoteStreamEvent {
    pub diagram_id: Id,
}

impl crate::StreamEvent for WalkthroughNoteStreamEvent {
    const FRAME: &'static str = "walkthroughNote";
}
