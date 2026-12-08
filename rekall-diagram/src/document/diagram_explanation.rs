use serde::{Deserialize, Serialize};

use super::WalkthroughChapter;

/// What a walkthrough tells a developer before any arrow: the direct answer to the question, the
/// rules that hold across the whole feature, and the stages its sequence is read in.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DiagramExplanation {
    pub answer: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub invariants: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub chapters: Vec<WalkthroughChapter>,
}
