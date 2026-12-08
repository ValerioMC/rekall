use rekall_diagram::{DiagramExplanation, Scenario};
use serde::Serialize;

use crate::diagram::{DiagramSheetView, DiagramSummaryView};

/// A diagram in full: its summary, the scenario it follows and the developer explanation it gives
/// (none on an imported or older one), and its sheets.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagramView {
    #[serde(flatten)]
    pub summary: DiagramSummaryView,
    pub scenario: Option<Scenario>,
    pub explanation: Option<DiagramExplanation>,
    pub sheets: Vec<DiagramSheetView>,
}
