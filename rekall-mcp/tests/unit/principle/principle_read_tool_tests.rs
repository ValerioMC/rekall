use rekall_kernel::Id;
use serde_json::json;

use super::*;

fn principle(title: &str, body: &str) -> PrincipleView {
    PrincipleView { id: Id::random(), topic_id: Id::random(), topic: "Other".into(), title: title.into(), body_markdown: body.into() }
}

fn rust_set(principles: Vec<PrincipleView>) -> Shelf {
    set_shelf(SharedPrincipleSetView { name: "Rust".into(), description: Some("Services.".into()), principles })
}

fn scope(arguments: serde_json::Value) -> Result<Scope, ToolError> {
    scope_of(&Arguments::of(Some(&arguments)))
}

#[test]
fn the_arguments_say_what_is_read() {
    assert!(matches!(scope(json!({})), Ok(Scope::Library)));
    assert!(matches!(scope(json!({ "set": "Rust" })), Ok(Scope::Set(name)) if name == "Rust"));
    assert!(matches!(scope(json!({ "anchors": "project:vega" })), Ok(Scope::Project(project)) if project.label == "vega"));
    assert!(matches!(scope(json!({ "set": "Rust", "anchors": "project:vega" })), Err(ToolError::Failure(_))));
}

#[test]
fn a_listing_gives_titles_and_sizes_and_no_text() {
    let said = listing(&[rust_set(vec![principle("How to log", "With fields.")])]);

    assert_eq!(said, "## Set \"Rust\"\nServices.\n- How to log (12 characters)");
}

#[test]
fn an_empty_library_and_an_empty_set_say_so() {
    assert!(listing(&[]).contains("no principles here yet"));
    assert!(listing(&[rust_set(Vec::new())]).contains("No principles yet."));
}

#[test]
fn a_principle_is_read_whole_by_its_title_ignoring_case() {
    let shelves = [rust_set(vec![principle("How to log", "With fields.")])];

    let said = whole(&shelves, " how TO log ");

    assert!(matches!(said, Ok(text) if text == "# How to log\nSet \"Rust\"\n\nWith fields."));
}

#[test]
fn an_unknown_title_is_refused_with_the_titles_there_are() {
    let shelves = [rust_set(vec![principle("How to log", "With fields.")])];

    let said = whole(&shelves, "How to test");

    assert!(matches!(said, Err(ToolError::Failure(message)) if message.contains("How to log")));
}

#[test]
fn a_group_says_how_the_project_takes_it() {
    let adopted = group_shelf(PrincipleGroupView {
        origin: PrincipleOrigin::Set { id: Id::random(), name: "Rust".into(), language: None, adopted: true },
        principles: Vec::new(),
    });
    let own = group_shelf(PrincipleGroupView { origin: PrincipleOrigin::Project, principles: Vec::new() });

    assert_eq!(adopted.heading, "Set \"Rust\", adopted whole");
    assert_eq!(own.heading, "The project's own");
}
