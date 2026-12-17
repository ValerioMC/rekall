use rekall_kernel::{Id, Instant};
use rekall_store::{mockup_review, MockupReviewState};

/// Persisted mockup review state of a task.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MockupReviewView {
    pub task_id: Id,
    pub state: MockupReviewState,
    pub step_id: Option<Id>,
    pub revision: Id,
    pub approved_path: Option<String>,
    pub updated_at: Instant,
}

impl MockupReviewView {
    pub fn of(model: &mockup_review::Model) -> Self {
        Self {
            task_id: model.task_id,
            state: model.state,
            step_id: model.step_id,
            revision: model.revision,
            approved_path: model.approved_path.clone(),
            updated_at: model.updated_at,
        }
    }
}
