use serde::{Deserialize, Serialize};

/// A project's blueprint.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlueprintSnapshot {
    pub markdown: String,
}
