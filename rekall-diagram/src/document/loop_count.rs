use serde::{Deserialize, Serialize};

/// How many times the scenario runs a `loop` block, and what changes between its passes.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LoopCount {
    pub passes: u32,
    pub note: String,
}
