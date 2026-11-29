use crate::knowledge::{DueTaskView, KnowledgeBaseView, KnowledgeCoverageView};

/// What a session scanning a project's tasks reads: what is known already, how far the scan is and
/// the next tasks to read, oldest first.
#[derive(Clone, Debug)]
pub struct ProjectKnowledgeView {
    pub coverage: KnowledgeCoverageView,
    pub next_due: Vec<DueTaskView>,
    pub base: KnowledgeBaseView,
}
