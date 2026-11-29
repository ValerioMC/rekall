use crate::knowledge::{KnowledgeBaseView, TaskSourcesView};

/// What a session reads before proposing what a task adds: the task's sources beside what the
/// knowledge base already says.
#[derive(Clone, Debug)]
pub struct TaskKnowledgeView {
    pub task: TaskSourcesView,
    pub base: KnowledgeBaseView,
}
