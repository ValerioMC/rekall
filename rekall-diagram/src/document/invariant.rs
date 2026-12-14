use serde::{Deserialize, Serialize};

/// A rule that holds across a walkthrough: plain text, or text with the steps that enforce it,
/// written as step references (`#2`, `1#3`).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged, rename_all = "camelCase", deny_unknown_fields)]
pub enum Invariant {
    Text(String),
    Linked { text: String, steps: Vec<String> },
}

impl Invariant {
    pub fn text(&self) -> &str {
        match self {
            Invariant::Text(text) | Invariant::Linked { text, .. } => text,
        }
    }
}
