use rekall_core::principle::PrincipleGroupView;
use rekall_kernel::Id;
use serde::Serialize;

/// A project's choice, what a session receives because of it, and how long that text is.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPrinciplesView {
    pub set_ids: Vec<Id>,
    pub principle_ids: Vec<Id>,
    pub left_out_ids: Vec<Id>,
    pub groups: Vec<PrincipleGroupView>,
    pub total_characters: usize,
}
