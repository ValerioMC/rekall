use rekall_kernel::Id;
use serde::{Deserialize, Serialize};

/// A Where to find it entry as its page held it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EntryVersion {
    pub name: String,
    pub address: String,
    pub environment: String,
    pub note: String,
    pub project_connection_id: Option<Id>,
    pub source_task_id: Option<Id>,
}
