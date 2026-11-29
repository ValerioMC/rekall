use rekall_kernel::Id;
use serde::Serialize;

/// Why a waiting entry cannot be accepted on its own: the page it goes on is not there.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "SCREAMING_SNAKE_CASE", rename_all_fields = "camelCase")]
pub enum ChangeBlocker {
    /// The page is itself a waiting change, which has to be accepted first.
    PageWaiting { change_id: Id, page: String },
    /// The change that would have added the page was rejected.
    PageRejected { page: String },
}
