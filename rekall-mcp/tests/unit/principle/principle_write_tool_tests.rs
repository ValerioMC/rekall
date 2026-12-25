use rekall_core::ProjectRef;
use serde_json::json;

use super::*;

fn draft(arguments: serde_json::Value) -> Result<PrincipleDraft, ToolError> {
    draft_of(&Arguments::of(Some(&arguments)))
}

fn written(home: PrincipleWrittenHome, replaced: bool) -> String {
    report(&PrincipleWritten { title: "How to log".into(), topic: "Errors".into(), home, replaced, body_characters: 12 })
}

fn a_set(framework: Option<&str>, new_language: bool, new_framework: bool) -> PrincipleWrittenHome {
    PrincipleWrittenHome::Set { language: "Rust".into(), framework: framework.map(str::to_string), new_language, new_framework }
}

fn refused(arguments: serde_json::Value, expected: &str) -> bool {
    matches!(draft(arguments), Err(ToolError::Failure(message)) if message.contains(expected))
}

#[test]
fn a_language_and_framework_make_a_shared_draft() {
    let arguments = json!({ "language": "Rust", "framework": "Tauri", "description": "Windows.", "topic": "Errors", "title": "How to log", "body": "Fields." });

    let made = draft(arguments);

    let home = PrincipleHome::Set { language: "Rust".into(), framework: Some("Tauri".into()), description: Some("Windows.".into()) };
    assert!(matches!(made, Ok(draft) if draft.home == home && draft.topic == "Errors" && !draft.replace));
}

#[test]
fn a_project_anchor_makes_a_draft_of_that_project() {
    let made = draft(json!({ "anchors": "project:vega", "topic": "Errors", "title": "How to log", "body": "Fields.", "replace": true }));

    assert!(matches!(made, Ok(draft) if draft.home == PrincipleHome::Project(ProjectRef::bare("vega")) && draft.replace));
}

#[test]
fn a_draft_needs_exactly_one_home() {
    assert!(refused(json!({ "topic": "Errors", "title": "How to log", "body": "Fields." }), "exactly one"));
    let both = json!({ "language": "Rust", "anchors": "project:vega", "topic": "Errors", "title": "How to log", "body": "Fields." });
    assert!(refused(both, "exactly one"));
}

#[test]
fn a_framework_goes_only_beside_a_language() {
    let alone = json!({ "framework": "Tauri", "topic": "Errors", "title": "How to log", "body": "Fields." });
    let own = json!({ "framework": "Tauri", "anchors": "project:vega", "topic": "Errors", "title": "How to log", "body": "Fields." });

    assert!(refused(alone, "only beside `language`"));
    assert!(refused(own, "only beside `language`"));
}

#[test]
fn a_draft_needs_a_topic() {
    let made = draft(json!({ "language": "Rust", "title": "How to log", "body": "Fields." }));

    assert!(matches!(made, Err(ToolError::Illegal(message)) if message.contains("topic")));
}

#[test]
fn the_report_names_the_home_the_topic_and_what_was_created() {
    let language = written(a_set(None, true, false), false);
    let framework = written(a_set(Some("Tauri"), false, true), false);
    let both = written(a_set(Some("Tauri"), true, true), false);

    assert!(language.contains("added to the new language \"Rust\", under Errors (12 characters)"), "{language}");
    assert!(language.contains("takes it or chooses it"), "{language}");
    assert!(framework.contains("added to the new framework \"Tauri\" of \"Rust\", under Errors"), "{framework}");
    assert!(both.contains("the new framework \"Tauri\" of the new language \"Rust\""), "{both}");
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

#[test]
fn the_report_calls_general_by_its_name_and_not_a_language() {
    let said = written(PrincipleWrittenHome::General, false);

    assert!(said.contains("added to General, under Errors"), "{said}");
    assert!(said.contains("takes it or chooses it"), "{said}");
}
