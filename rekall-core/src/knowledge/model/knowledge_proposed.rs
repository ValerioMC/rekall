use crate::knowledge::{KnowledgeChangeView, RecordedChange};

/// What a proposal came to: the changes it recorded, everything now waiting on the project and the
/// tasks marked read.
#[derive(Clone, Debug)]
pub struct KnowledgeProposed {
    pub project_anchor: String,
    pub recorded: Vec<RecordedChange>,
    pub waiting: Vec<KnowledgeChangeView>,
    pub covered: Vec<String>,
}
