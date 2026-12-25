use serde::{Deserialize, Serialize};

use crate::principle::{PrincipleFilePrinciple, PrincipleFileUse};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrincipleFileSource {
    pub language: String,
    pub framework: Option<String>,
    pub description: Option<String>,
    #[serde(rename = "use")]
    pub usage: PrincipleFileUse,
    pub principles: Vec<PrincipleFilePrinciple>,
}
