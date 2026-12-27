use serde::{Deserialize, Serialize};

use crate::principle::{PrincipleFilePrinciple, PrincipleFileUse};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrincipleFileSource {
    pub language: String,
    pub framework: Option<String>,
    pub description: Option<String>,
    #[serde(rename = "filePatterns", default, skip_serializing_if = "Option::is_none")]
    pub file_patterns: Option<Vec<String>>,
    #[serde(rename = "packageNames", default, skip_serializing_if = "Option::is_none")]
    pub package_names: Option<Vec<String>>,
    #[serde(rename = "use")]
    pub usage: PrincipleFileUse,
    pub principles: Vec<PrincipleFilePrinciple>,
}
