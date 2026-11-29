use serde::{Deserialize, Serialize};

use super::EntryVersion;

/// A page as it was, with the entries it held, in their order.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageVersion {
    pub title: String,
    pub area: String,
    pub body: String,
    pub entries: Vec<EntryVersion>,
}
