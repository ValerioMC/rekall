use serde::{Deserialize, Serialize};

/// A component: what it is called, its folder, the summary every context carries and its description.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComponentSnapshot {
    pub name: String,
    pub folder: String,
    pub summary: String,
    pub description: String,
}
