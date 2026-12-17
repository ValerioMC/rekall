use rekall_kernel::{Id, Instant, RekallError};
use rekall_store::{mockup_review, MockupReviewState, TaskStepState};

use super::*;

fn waiting(step_id: Option<Id>) -> mockup_review::Model {
    mockup_review::Model {
        task_id: Id::random(),
        state: MockupReviewState::Waiting,
        step_id,
        revision: Id::random(),
        approved_path: None,
        updated_at: Instant::now(),
    }
}

fn approved(step_id: Option<Id>) -> mockup_review::Model {
    mockup_review::Model {
        state: MockupReviewState::Approved,
        approved_path: Some("/tmp/approved".into()),
        ..waiting(step_id)
    }
}

#[test]
fn holds_only_when_live_preview_is_on_and_state_is_waiting() {
    let wait = waiting(None);
    let ok = approved(None);
    assert!(is_held(true, Some(&wait)));
    assert!(!is_held(false, Some(&wait)));
    assert!(!is_held(true, Some(&ok)));
    assert!(!is_held(true, None));
}

#[test]
fn refuses_claiming_any_step_while_held() {
    let step_a = Id::random();
    let step_b = Id::random();
    let review = waiting(Some(step_a));

    assert!(matches!(check_step_transition(true, Some(&review), step_a, TaskStepState::Claimed), Err(RekallError::Conflict(_))));
    assert!(matches!(check_step_transition(true, Some(&review), step_b, TaskStepState::Claimed), Err(RekallError::Conflict(_))));
    assert!(check_step_transition(false, Some(&review), step_a, TaskStepState::Claimed).is_ok());
    assert!(check_step_transition(true, Some(&approved(Some(step_a))), step_a, TaskStepState::Claimed).is_ok());
}

#[test]
fn allows_running_only_the_held_step_or_any_step_when_step_id_is_null() {
    let step_a = Id::random();
    let step_b = Id::random();
    let pinned = waiting(Some(step_a));
    let unpinned = waiting(None);

    assert!(check_step_transition(true, Some(&pinned), step_a, TaskStepState::Running).is_ok());
    assert!(matches!(check_step_transition(true, Some(&pinned), step_b, TaskStepState::Running), Err(RekallError::Conflict(_))));
    assert!(check_step_transition(true, Some(&unpinned), step_b, TaskStepState::Running).is_ok());
    assert!(check_step_transition(true, Some(&pinned), step_b, TaskStepState::Open).is_ok());
}

#[test]
fn refuses_wrapup_claim_only_for_stepless_held_tasks() {
    let review = waiting(None);

    assert!(matches!(check_wrapup_claim(true, Some(&review), true), Err(RekallError::Conflict(_))));
    assert!(check_wrapup_claim(true, Some(&review), false).is_ok());
    assert!(check_wrapup_claim(false, Some(&review), true).is_ok());
    assert!(check_wrapup_claim(true, Some(&approved(None)), true).is_ok());
}

#[test]
fn context_hides_waiting_when_live_preview_is_off_but_keeps_approved() {
    let wait = waiting(None);
    let ok = approved(None);

    assert!(visible_in_context(true, &wait));
    assert!(!visible_in_context(false, &wait));
    assert!(visible_in_context(false, &ok));
}
