use serde::Serialize;

use crate::principle::{PrincipleFileUse, PrincipleImportEntryView};

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleImportSourceView {
    pub language: String,
    pub framework: Option<String>,
    #[serde(rename = "use")]
    pub usage: PrincipleFileUse,
    pub applying_beyond_file: usize,
    pub principles: Vec<PrincipleImportEntryView>,
}
