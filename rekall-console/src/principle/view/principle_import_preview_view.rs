use serde::Serialize;

use crate::principle::{PrincipleImportEntryView, PrincipleImportSourceView};

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleImportPreviewView {
    pub project_title: String,
    pub new_languages: Vec<String>,
    pub new_frameworks: Vec<String>,
    pub new_topics: Vec<String>,
    pub sources: Vec<PrincipleImportSourceView>,
    pub own: Vec<PrincipleImportEntryView>,
    pub principles_after: usize,
    pub changes_choice: bool,
}
