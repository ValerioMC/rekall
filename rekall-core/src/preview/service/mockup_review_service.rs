use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{mockup_review, task, MockupReviewState, TaskStepState};

use crate::preview::rule::mockup_review_rule;
use crate::preview::MockupReviewView;
use crate::{in_read, in_write, load, Ctx, Tx};

/// Persists and enforces per-task mockup review holds.
#[derive(Clone)]
pub struct MockupReviewService {
    ctx: Ctx,
}

impl MockupReviewService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn find(&self, task_id: Id) -> Result<Option<MockupReviewView>> {
        in_read!(&self.ctx, |tx| self.find_in(&tx, task_id).await)
    }

    pub async fn find_in(&self, tx: &Tx, task_id: Id) -> Result<Option<MockupReviewView>> {
        Ok(repo::mockup_review::find_of_task(tx.db(), task_id).await?.as_ref().map(MockupReviewView::of))
    }

    /// The review state a session's context should show: waiting only while `live_preview` is on.
    pub async fn context_view_in(&self, tx: &Tx, task_id: Id, live_preview: bool) -> Result<Option<MockupReviewView>> {
        let Some(row) = repo::mockup_review::find_of_task(tx.db(), task_id).await? else {
            return Ok(None);
        };
        Ok(mockup_review_rule::visible_in_context(live_preview, &row).then(|| MockupReviewView::of(&row)))
    }

    /// Upserts `WAITING` on publish, recording the revision and the task's first running step if any.
    pub async fn mark_waiting(&self, task_id: Id, revision: Id) -> Result<MockupReviewView> {
        in_write!(&self.ctx, |tx| self.mark_waiting_in(&tx, task_id, revision).await)
    }

    pub async fn mark_waiting_in(&self, tx: &Tx, task_id: Id, revision: Id) -> Result<MockupReviewView> {
        let step_id = load::steps_of(tx.db(), task_id)
            .await?
            .into_iter()
            .find(|step| step.state.running())
            .map(|step| step.id);
        let saved = repo::mockup_review::upsert(
            tx.db(),
            mockup_review::Model {
                task_id,
                state: MockupReviewState::Waiting,
                step_id,
                revision,
                approved_path: None,
                updated_at: self.ctx.now(),
            },
        )
        .await?;
        Ok(MockupReviewView::of(&saved))
    }

    /// Records browser approval with the exported approved folder path, lifting the hold.
    pub async fn mark_approved(&self, task_id: Id, revision: Id, approved_path: String) -> Result<MockupReviewView> {
        in_write!(&self.ctx, |tx| self.mark_approved_in(&tx, task_id, revision, approved_path).await)
    }

    pub async fn mark_approved_in(
        &self,
        tx: &Tx,
        task_id: Id,
        revision: Id,
        approved_path: String,
    ) -> Result<MockupReviewView> {
        let step_id = repo::mockup_review::find_of_task(tx.db(), task_id).await?.and_then(|row| row.step_id);
        let saved = repo::mockup_review::upsert(
            tx.db(),
            mockup_review::Model {
                task_id,
                state: MockupReviewState::Approved,
                step_id,
                revision,
                approved_path: Some(approved_path),
                updated_at: self.ctx.now(),
            },
        )
        .await?;
        Ok(MockupReviewView::of(&saved))
    }

    /// Enforces the mockup hold for a session's step transition.
    pub async fn require_step_transition_in(
        &self,
        tx: &Tx,
        task: &task::Model,
        step_id: Id,
        target: TaskStepState,
    ) -> Result<()> {
        let project = load::project_of(tx.db(), task).await?;
        let review = repo::mockup_review::find_of_task(tx.db(), task.id).await?;
        mockup_review_rule::check_step_transition(project.live_preview, review.as_ref(), step_id, target)
    }

    /// Enforces the mockup hold when a session claims a stepless task via its wrapup.
    pub async fn require_wrapup_claim_in(&self, tx: &Tx, task: &task::Model) -> Result<()> {
        if !load::review_active(tx.db(), task.id).await? {
            return Ok(());
        }
        let project = load::project_of(tx.db(), task).await?;
        let review = repo::mockup_review::find_of_task(tx.db(), task.id).await?;
        mockup_review_rule::check_wrapup_claim(project.live_preview, review.as_ref(), true)
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/preview/service/mockup_review_service_tests.rs"]
mod tests;
