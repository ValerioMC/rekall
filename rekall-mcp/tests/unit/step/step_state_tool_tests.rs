use super::super::step_view_fixture::step;
use super::*;

fn running(position: i32, starts_session: bool, principles: &[&str]) -> TaskStepView {
    let principles = principles.iter().map(|name| name.to_string()).collect();
    TaskStepView { starts_session, principles, ..step(position, "Wire", TaskStepState::Running, None) }
}

#[test]
fn a_running_step_that_opens_a_session_says_what_it_names() {
    for opening in [running(0, false, &["Rust", "Rust/Axum"]), running(3, true, &["Rust", "Rust/Axum"])] {
        let line = names_the_session_may_lack(&opening).unwrap();

        assert!(line.contains("Rust, Rust/Axum"), "{line}");
        assert!(line.contains("rekall_load_principles"), "{line}");
    }
}

#[test]
fn a_step_that_joins_a_session_names_nothing_and_neither_does_one_with_no_names() {
    assert_eq!(names_the_session_may_lack(&running(2, false, &["Rust"])), None);
    assert_eq!(names_the_session_may_lack(&running(0, false, &[])), None);
}

#[test]
fn only_a_step_that_starts_running_is_told() {
    let claimed = TaskStepView { state: TaskStepState::Claimed, ..running(0, false, &["Rust"]) };

    assert_eq!(names_the_session_may_lack(&claimed), None);
}
