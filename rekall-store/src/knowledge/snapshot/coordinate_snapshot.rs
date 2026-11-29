use rekall_kernel::Id;
use serde::{Deserialize, Serialize};

/// A Where to find it entry. `page_id` is empty while its page is itself still a proposed add.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoordinateSnapshot {
    pub page: String,
    pub page_id: Option<Id>,
    pub name: String,
    pub environment: String,
    pub address: String,
    pub note: String,
    /// The label of the project's connection that reaches it.
    pub connection: Option<String>,
}
