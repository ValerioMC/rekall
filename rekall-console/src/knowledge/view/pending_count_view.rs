use rekall_kernel::Id;
use serde::Serialize;

/// How many changes wait on one project.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingCountView {
    pub project_id: Id,
    pub count: usize,
}
