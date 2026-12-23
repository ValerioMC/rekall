use rekall_kernel::Id;
use serde::Serialize;

/// A project that uses a set or a principle: by adopting the set, or else by picking from it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleUseView {
    pub project_id: Id,
    pub project_title: String,
    pub adopts_set: bool,
}
