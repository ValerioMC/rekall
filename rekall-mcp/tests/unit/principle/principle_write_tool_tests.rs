use rekall_core::ProjectRef;
use serde_json::json;

use super::*;

fn draft(arguments: serde_json::Value) -> Result<PrincipleDraft, ToolError> {
    draft_of(&Arguments::of(Some(&arguments)))
}

fn written(home: PrincipleWrittenHome, replaced: bool) -> String {
    report(&PrincipleWritten { title: "How to log".into(), home, replaced, body_characters: 12 })
}

#[test]
fn a_set_name_makes_a_shared_draft() {
    let made = draft(json!({ "set": "Rust application", "set_description": "Services.", "title": "How to log", "body": "Fields." }));

    let home = PrincipleHome::Set { name: "Rust application".into(), description: Some("Services.".into()) };
    assert!(matches!(made, Ok(draft) if draft.home == home && !draft.replace));
}

#[test]
fn a_project_anchor_makes_a_draft_of_that_project() {
    let made = draft(json!({ "anchors": "project:vega", "title": "How to log", "body": "Fields.", "replace": true }));

    assert!(matches!(made, Ok(draft) if draft.home == PrincipleHome::Project(ProjectRef::bare("vega")) && draft.replace));
}

#[test]
fn a_draft_needs_exactly_one_home() {
    let neither = draft(json!({ "title": "How to log", "body": "Fields." }));
    let both = draft(json!({ "set": "Rust", "anchors": "project:vega", "title": "How to log", "body": "Fields." }));

    assert!(matches!(neither, Err(ToolError::Failure(message)) if message.contains("exactly one")));
    assert!(matches!(both, Err(ToolError::Failure(message)) if message.contains("exactly one")));
}

#[test]
fn a_new_set_is_reported_as_new_and_as_adopted_by_nobody_yet() {
    let said = written(PrincipleWrittenHome::Set { name: "Rust".into(), created: true }, false);

    assert!(said.contains("added to the new set \"Rust\" (12 characters)"), "{said}");
    assert!(said.contains("adopts the set"), "{said}");
}

#[test]
fn a_rewrite_of_a_projects_own_says_its_sessions_receive_it() {
    let said = written(PrincipleWrittenHome::Project { anchor: "project:vega".into() }, true);

    assert!(said.contains("rewritten in `project:vega`"), "{said}");
    assert!(said.contains("Every session of that project"), "{said}");
}

#[test]
fn a_taken_title_reaches_the_session_as_a_refusal() {
    let told = refusal(RekallError::conflict("A principle titled 'How to log' already exists there."));

    assert!(matches!(told, ToolError::Failure(message) if message.contains("already exists")));
}
