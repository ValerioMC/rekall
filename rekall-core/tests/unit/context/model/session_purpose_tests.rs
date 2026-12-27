use super::*;

const PACKAGED_COMMAND: &str = include_str!("../../../../../.claude/commands/rk.md");

fn words_of_the_mode_table() -> Vec<&'static str> {
    PACKAGED_COMMAND
        .lines()
        .skip_while(|line| !line.starts_with("| Bare word in the terms"))
        .skip(2)
        .take_while(|line| line.starts_with('|'))
        .filter_map(|line| line.split('`').nth(1))
        .filter(|word| !word.ends_with(':'))
        .collect()
}

fn assert_each(words: &[&str], expected: SessionPurpose) {
    for word in words {
        assert_eq!(SessionPurpose::of_mode(Some(word)), expected, "{word}");
    }
}

#[test]
fn a_session_that_plans_or_merges_loads_everything() {
    assert_each(&["plan", "replan", "revise", "merge"], SessionPurpose::Everything);
}

#[test]
fn a_session_that_works_on_a_task_is_a_work_session() {
    assert_each(&["work", "start", "done"], SessionPurpose::Work);
}

#[test]
fn every_other_word_of_the_mode_table_writes_no_code() {
    let planning = ["plan", "replan", "revise", "merge"];
    let others: Vec<&str> = words_of_the_mode_table().into_iter().filter(|word| !planning.contains(word)).collect();

    assert!(others.len() >= 18, "{others:?}");
    assert_each(&others, SessionPurpose::NoCode);
}

#[test]
fn no_word_or_an_unknown_one_loads_everything() {
    assert_eq!(SessionPurpose::of_mode(None), SessionPurpose::Everything);
    assert_each(&["daydream", "Plan", ""], SessionPurpose::Everything);
}
