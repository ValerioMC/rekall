use rekall_store::{project, task};

/// The project a call writes to, and the task its writer is working on when it named one.
pub(in crate::knowledge) struct WriteTarget {
    pub project: project::Model,
    pub task: Option<task::Model>,
}
