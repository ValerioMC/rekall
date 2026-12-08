use rekall_kernel::Id;
use serde::Serialize;

use crate::diagram::{DiagramFreshness, LinkDriftView};

/// A diagram's code links held against the project folder and the commit it was written at.
/// `can_relink_lines` says every drifted link only shifted, so its lines can be updated in place.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagramDriftView {
    pub diagram_id: Id,
    pub status: DiagramFreshness,
    pub commit_hash: Option<String>,
    pub current_head: Option<String>,
    pub can_relink_lines: bool,
    pub drifted_links: Vec<LinkDriftView>,
}
