use serde::{Deserialize, Serialize};

use super::{Invariant, Term, WalkthroughChapter, WalkthroughObject};

/// What a walkthrough tells a developer before any arrow: the direct answer to the question, the
/// rules that hold across the whole feature, and the stages its sequence is read in. It may also
/// carry the task history it came from, the domain terms it uses and the objects its request makes.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DiagramExplanation {
    pub answer: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provenance: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub invariants: Vec<Invariant>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub chapters: Vec<WalkthroughChapter>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub terms: Vec<Term>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub objects: Vec<WalkthroughObject>,
}
