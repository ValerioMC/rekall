use serde::{Deserialize, Serialize};

/// A page: its title, the title of its area and its markdown.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageSnapshot {
    pub title: String,
    pub area: String,
    pub body: String,
}
