use rekall_kernel::Id;
use serde::Serialize;

use crate::diagram::{DiagramDriftView, DiagramFreshness};

/// What a gallery card shows of a diagram's drift: its status and how many links drifted.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagramDriftSummaryView {
    pub diagram_id: Id,
    pub status: DiagramFreshness,
    pub drifted_count: usize,
    pub can_relink_lines: bool,
}

impl DiagramDriftSummaryView {
    pub fn of(drift: &DiagramDriftView) -> Self {
        Self {
            diagram_id: drift.diagram_id,
            status: drift.status,
            drifted_count: drift.drifted_links.len(),
            can_relink_lines: drift.can_relink_lines,
        }
    }
}
