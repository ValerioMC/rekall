use rekall_store::task;

use crate::knowledge::KnowledgeCoverageView;

/// A project's scan as it stands: the counts and the tasks still due, oldest first.
#[derive(Clone, Debug)]
pub struct ProjectCoverage {
    pub counts: KnowledgeCoverageView,
    pub due: Vec<task::Model>,
}
