use rekall_core::knowledge::KnowledgeChangeView;
use rekall_kernel::Id;
use serde::Serialize;

use crate::knowledge::TrialView;

/// A decided change. An accepted removal whose record is still gone names the version that brings
/// it back; a restructure's change says what reverting or applying it again takes.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettledChangeView {
    #[serde(flatten)]
    pub change: KnowledgeChangeView,
    pub restorable_version_id: Option<Id>,
    pub trial: Option<TrialView>,
}
