use rekall_core::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};
use rekall_kernel::{Id, Instant};

use super::*;

fn loaded(step_number: Option<i32>, titles: &[&str]) -> LoadedPrinciples {
    let now = Instant::now();
    let principles = titles.iter().map(|title| PrincipleView {
        id: Id::random(), topic_id: Id::random(), topic: "Errors".into(), title: title.to_string(), body_markdown: format!("Body of {title}."),
        created_at: now, updated_at: now,
    });
    let origin = PrincipleOrigin::Set { id: Id::random(), name: "Vue".into(), language: Some("TypeScript".into()), general: false, adopted: true };
    let groups = if titles.is_empty() { Vec::new() } else { vec![PrincipleGroupView { origin, principles: principles.collect() }] };
    LoadedPrinciples { task_anchor: "task:VG-1".into(), step_number, changed: true, groups }
}

#[test]
fn the_answer_says_where_the_names_went_and_carries_each_principle_whole() {
    let answer = report(loaded(Some(2), &["Declare props", "Emit events"]));

    assert!(answer.starts_with("Loaded for step 2 of `task:VG-1`."), "{answer}");
    for title in ["Declare props", "Emit events"] {
        let whole = format!("# {title}\nVue, a framework of TypeScript: taken whole, topic Errors\n\nBody of {title}.");
        assert!(answer.contains(&whole), "{answer}");
    }
}

#[test]
fn a_task_with_no_steps_is_named_alone() {
    assert!(report(loaded(None, &["Declare props"])).starts_with("Loaded for `task:VG-1`."));
}

#[test]
fn names_every_context_holds_already_say_there_is_nothing_to_load() {
    assert_eq!(report(loaded(Some(1), &[])), texts::NOTHING_TO_LOAD);
}

#[test]
fn a_finished_step_is_an_answer_the_session_can_act_on() {
    let refusal = refused(RekallError::conflict("'Wire' is claimed."));

    assert!(matches!(refusal, ToolError::Failure(message) if message.contains("claimed")));
}
