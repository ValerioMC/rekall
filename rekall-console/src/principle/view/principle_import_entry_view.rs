use serde::Serialize;

use crate::principle::{PrincipleImportHeldView, PrincipleImportState};

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleImportEntryView {
    pub topic: String,
    pub title: String,
    pub body_markdown: String,
    pub state: PrincipleImportState,
    pub left_out: bool,
    pub held: Option<PrincipleImportHeldView>,
}
