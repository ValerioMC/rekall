//! Decisions on when a task's mockup review holds session transitions and claims.

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::{mockup_review, MockupReviewState, TaskStepState};

/// True while the project enables mockup review and the task's mockup waits for approval.
pub fn is_held(live_preview: bool, review: Option<&mockup_review::Model>) -> bool {
    live_preview && review.is_some_and(|row| row.state == MockupReviewState::Waiting)
}

/// Refuses session step moves while a mockup waits for browser approval.
pub fn check_step_transition(
    live_preview: bool,
    review: Option<&mockup_review::Model>,
    step_id: Id,
    target: TaskStepState,
) -> Result<()> {
    if !is_held(live_preview, review) {
        return Ok(());
    }
    let review = review.expect("is_held guarantees a waiting review row");
    match target {
        TaskStepState::Claimed => Err(RekallError::conflict(
            "This task's mockup is waiting for approval in the browser. Apply any review comments and publish again; \
             do not claim any step until the user presses OK.",
        )),
        TaskStepState::Running if review.step_id.is_some_and(|held_step| held_step != step_id) => {
            Err(RekallError::conflict(
                "This task's mockup is waiting for approval in the browser. Finish the mockup review before starting \
                 another step.",
            ))
        }
        TaskStepState::Open | TaskStepState::Running | TaskStepState::Draft | TaskStepState::Done => Ok(()),
    }
}

/// Refuses claiming a stepless task by wrapup while its mockup waits for approval.
pub fn check_wrapup_claim(
    live_preview: bool,
    review: Option<&mockup_review::Model>,
    has_no_steps: bool,
) -> Result<()> {
    if has_no_steps && is_held(live_preview, review) {
        return Err(RekallError::conflict(
            "This task's mockup is waiting for approval in the browser. Apply any review comments and publish again; \
             do not claim this task until the user presses OK.",
        ));
    }
    Ok(())
}

/// A waiting review shows in context only while the hold is active; an approved one always shows its path.
pub fn visible_in_context(live_preview: bool, review: &mockup_review::Model) -> bool {
    live_preview || review.state == MockupReviewState::Approved
}

#[cfg(test)]
#[path = "../../../tests/unit/preview/rule/mockup_review_rule_tests.rs"]
mod tests;
