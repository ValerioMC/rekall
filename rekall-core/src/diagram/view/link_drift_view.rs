use serde::Serialize;

use crate::diagram::LinkDriftKind;

/// One cited span that no longer matches the code: where it sits in the document
/// (`sheets[sheet].links[key][source_index]`), what it cited, and what became of it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkDriftView {
    pub sheet: usize,
    pub key: String,
    pub source_index: usize,
    pub file: String,
    pub start_line: Option<u32>,
    pub end_line: Option<u32>,
    pub symbol: Option<String>,
    pub kind: LinkDriftKind,
}
