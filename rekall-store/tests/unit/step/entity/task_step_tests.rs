use super::*;

fn new_step() -> Model {
    Model::new(Id::random(), "Aggregate the rows".into(), 0, Instant::now())
}

#[test]
fn a_step_opens_draft_with_nothing_behind_it() {
    let step = new_step();
    assert_eq!(step.state, TaskStepState::Draft);
    assert!(!step.is_done());
    assert!(step.running_at.is_none());
    assert!(step.claimed_at.is_none());
    assert!(step.done_at.is_none());
    assert!(step.completed_at().is_none());
}

#[test]
fn promoting_a_draft_to_open_leaves_nothing_behind_it() {
    let mut step = new_step();
    step.mark_state(TaskStepState::Open);
    assert_eq!(step.state, TaskStepState::Open);
    assert!(step.running_at.is_none());
    assert!(step.claimed_at.is_none());
    assert!(step.done_at.is_none());
}

#[test]
fn running_then_claimed_then_done_each_move_stamps_its_own_moment() {
    let mut step = new_step();
    step.mark_state(TaskStepState::Running);
    assert!(step.running_at.is_some());
    assert!(step.claimed_at.is_none());
    assert!(step.done_at.is_none());

    step.mark_state(TaskStepState::Claimed);
    assert!(step.claimed_at.is_some());
    assert!(step.done_at.is_none());
    assert_eq!(step.completed_at(), step.claimed_at, "finished when it was claimed, not when ticked");

    step.mark_state(TaskStepState::Done);
    assert!(step.is_done());
    assert!(step.done_at.is_some());
    assert_eq!(step.completed_at(), step.claimed_at, "still measured from the claim");
}

#[test]
fn claiming_straight_from_open_still_records_that_it_must_have_been_running() {
    let mut step = new_step();
    step.mark_state(TaskStepState::Claimed);
    assert!(step.running_at.is_some());
    assert!(step.claimed_at.is_some());
}

#[test]
fn reopening_clears_every_moment() {
    let mut step = new_step();
    step.mark_state(TaskStepState::Running);
    step.mark_state(TaskStepState::Claimed);
    step.mark_state(TaskStepState::Done);

    step.mark_state(TaskStepState::Open);

    assert_eq!(step.state, TaskStepState::Open);
    assert!(step.running_at.is_none());
    assert!(step.claimed_at.is_none());
    assert!(step.done_at.is_none());
    assert!(step.completed_at().is_none());
}

#[test]
fn marking_a_step_the_state_it_is_already_in_changes_nothing() {
    let mut step = new_step();
    step.mark_state(TaskStepState::Running);
    let running_at = step.running_at;
    std::thread::sleep(std::time::Duration::from_millis(2));
    step.mark_state(TaskStepState::Running);
    assert_eq!(step.running_at, running_at);
}

#[test]
fn sending_a_claim_back_keeps_its_detail_as_a_pass_and_clears_it_for_feedback() {
    let mut step = new_step();
    step.body_markdown = Some("Sum by month".into());
    step.mark_state(TaskStepState::Claimed);

    step.send_back(Instant::now()).unwrap();

    assert_eq!(step.state, TaskStepState::Open);
    assert!(step.body_markdown.is_none());
    let passes = step.passes().unwrap();
    assert_eq!(passes.len(), 1);
    assert_eq!(passes[0].detail_markdown.as_deref(), Some("Sum by month"));
}

#[test]
fn sending_a_claim_back_leaves_the_guide_in_place() {
    let mut step = new_step();
    step.guide_markdown = Some("Totals per month feed the report header".into());
    step.body_markdown = Some("Sum by month".into());
    step.mark_state(TaskStepState::Claimed);

    step.send_back(Instant::now()).unwrap();
    step.restore_sent_back_detail().unwrap();

    assert_eq!(step.guide_markdown.as_deref(), Some("Totals per month feed the report header"));
    assert_eq!(step.body_markdown.as_deref(), Some("Sum by month"));
}

#[test]
fn a_guide_longer_than_the_cap_is_refused() {
    let mut step = new_step();
    step.guide_markdown = Some("g".repeat(MAX_CHARACTERS + 1));

    assert!(step.validate().is_err());
}

#[test]
fn a_second_send_back_keeps_the_feedback_after_the_brief() {
    let mut step = new_step();
    step.body_markdown = Some("Sum by month".into());
    step.mark_state(TaskStepState::Claimed);
    step.send_back(Instant::now()).unwrap();
    step.body_markdown = Some("Group by week instead".into());
    step.mark_state(TaskStepState::Claimed);

    step.send_back(Instant::now()).unwrap();

    let details: Vec<Option<String>> = step.passes().unwrap().into_iter().map(|pass| pass.detail_markdown).collect();
    assert_eq!(details, vec![Some("Sum by month".into()), Some("Group by week instead".into())]);
}

#[test]
fn only_a_claimed_step_is_sent_back() {
    let mut step = new_step();
    step.mark_state(TaskStepState::Open);

    assert!(step.send_back(Instant::now()).is_err());
    assert!(step.passes().unwrap().is_empty());
}

#[test]
fn a_step_admits_visits_up_to_its_budget_and_without_one_any_number() {
    let mut step = new_step();
    assert!(step.admits_visit(1_000));

    step.max_visits = Some(2);

    assert!(step.admits_visit(1));
    assert!(!step.admits_visit(2));
}
