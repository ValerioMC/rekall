use rekall_core::knowledge::KnowledgeChangeView;
use serde::Serialize;

use crate::knowledge::ChangeBlocker;

/// A waiting change. `stale` is set when its record is no longer as it was when proposed, so it
/// cannot be accepted.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingChangeView {
    #[serde(flatten)]
    pub change: KnowledgeChangeView,
    pub stale: bool,
    pub blocker: Option<ChangeBlocker>,
}
