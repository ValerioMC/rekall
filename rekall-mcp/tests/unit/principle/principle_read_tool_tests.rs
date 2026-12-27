use rekall_core::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView, SharedPrincipleSetView};
use rekall_kernel::{Id, Instant};
use serde_json::json;

use super::*;

fn principle(title: &str, body: &str) -> PrincipleView {
    under(Id::random(), "Errors", title, body)
}

fn under(topic_id: Id, topic: &str, title: &str, body: &str) -> PrincipleView {
    let now = Instant::now();
    PrincipleView { id: Id::random(), topic_id, topic: topic.into(), title: title.into(), body_markdown: body.into(), created_at: now, updated_at: now }
}

fn rust_set(principles: Vec<PrincipleView>) -> Shelf {
    set_shelf(SharedPrincipleSetView { name: "Rust".into(), language: None, description: Some("Services.".into()), principles })
}

fn group(name: &str, language: Option<&str>, adopted: bool) -> Shelf {
    let origin = PrincipleOrigin::Set { id: Id::random(), name: name.into(), language: language.map(str::to_string), general: false, adopted };
    group_shelf(PrincipleGroupView { origin, principles: Vec::new() })
}

fn scope(arguments: serde_json::Value) -> Result<Scope, ToolError> {
    scope_of(&Arguments::of(Some(&arguments)))
}

fn refused(arguments: serde_json::Value, expected: &str) -> bool {
    matches!(scope(arguments), Err(ToolError::Failure(message)) if message.contains(expected))
}

#[test]
fn the_arguments_say_what_is_read() {
    assert!(matches!(scope(json!({})), Ok(Scope::Library)));
    assert!(matches!(scope(json!({ "language": "Rust" })), Ok(Scope::Set { language, framework: None }) if language == "Rust"));
    assert!(matches!(scope(json!({ "language": "Rust", "framework": "Tauri" })), Ok(Scope::Set { framework: Some(name), .. }) if name == "Tauri"));
    assert!(matches!(scope(json!({ "anchors": "project:vega" })), Ok(Scope::Project(project)) if project.label == "vega"));
}

#[test]
fn arguments_that_point_two_ways_are_refused() {
    assert!(refused(json!({ "language": "Rust", "anchors": "project:vega" }), "not both"));
    assert!(refused(json!({ "framework": "Tauri" }), "only beside `language`"));
    assert!(refused(json!({ "framework": "Tauri", "anchors": "project:vega" }), "only beside `language`"));
}

#[test]
fn a_listing_gives_titles_under_their_topics_with_sizes_and_no_text() {
    let errors = Id::random();
    let principles = vec![
        under(errors, "Errors", "How to return", "With fields."),
        under(errors, "Errors", "How to name", "Well."),
        under(Id::random(), "Testing", "How to test", "Once."),
    ];

    let said = listing(&[rust_set(principles)]);

    let expected = "## Rust\nServices.\n### Errors\n- How to return (12 characters)\n- How to name (5 characters)\n### Testing\n- How to test (5 characters)";
    assert_eq!(said, expected);
}

#[test]
fn the_topics_are_listed_with_their_hints() {
    let topics = [PrincipleTopicView { name: "Errors".into(), hint: Some("How failures travel.".into()) }, PrincipleTopicView { name: "Other".into(), hint: None }];

    assert_eq!(topic_listing(&topics), "## Topics\n- Errors: How failures travel.\n- Other");
}

#[test]
fn an_empty_library_and_an_empty_set_say_so() {
    assert!(listing(&[]).contains("no principles here yet"));
    assert!(listing(&[rust_set(Vec::new())]).contains("No principles yet."));
}

#[test]
fn a_principle_is_read_whole_by_its_title_ignoring_case() {
    let shelves = [rust_set(vec![principle("How to log", "With fields.")])];

    let said = titled(&shelves, " how TO log ");

    assert!(matches!(said, Ok(text) if text == "# How to log\nRust, topic Errors\n\nWith fields."));
}

#[test]
fn an_unknown_title_is_refused_with_the_titles_there_are() {
    let shelves = [rust_set(vec![principle("How to log", "With fields.")])];

    let said = titled(&shelves, "How to test");

    assert!(matches!(said, Err(ToolError::Failure(message)) if message.contains("How to log")));
}

#[test]
fn a_group_says_its_source_and_how_the_project_takes_it() {
    let own = group_shelf(PrincipleGroupView { origin: PrincipleOrigin::Project, principles: Vec::new() });

    assert_eq!(group("Rust", None, true).heading, "Rust: taken whole");
    assert_eq!(group("Tauri", Some("Rust"), false).heading, "Tauri, a framework of Rust: chosen one by one");
    assert_eq!(own.heading, "The project's own");
}

#[test]
fn general_is_called_by_its_name_alone() {
    let origin = PrincipleOrigin::Set { id: Id::random(), name: "General".into(), language: None, general: true, adopted: true };

    assert_eq!(group_shelf(PrincipleGroupView { origin, principles: Vec::new() }).heading, "General: taken whole");
}

fn wanted(arguments: serde_json::Value) -> Result<Wanted, ToolError> {
    let args = Arguments::of(Some(&arguments));
    wanted_of(&args, &scope_of(&args)?)
}

#[test]
fn whole_asks_for_every_text_and_a_title_narrows_it_to_one() {
    assert!(matches!(wanted(json!({ "language": "Rust" })), Ok(Wanted::Titles)));
    assert!(matches!(wanted(json!({ "language": "Rust", "whole": true })), Ok(Wanted::EveryText)));
    assert!(matches!(wanted(json!({ "anchors": "project:vega", "whole": "true" })), Ok(Wanted::EveryText)));
    assert!(matches!(wanted(json!({ "language": "Rust", "whole": true, "title": "How to log" })), Ok(Wanted::Titled(_))));
}

#[test]
fn whole_and_title_are_refused_with_neither_a_language_nor_anchors() {
    for (arguments, expected) in [
        (json!({ "whole": true }), "Pass `language` or `anchors` with `whole`."),
        (json!({ "title": "How to log" }), "Pass `language` or `anchors` with `title`."),
    ] {
        assert!(matches!(wanted(arguments), Err(ToolError::Failure(message)) if message == expected));
    }
}

#[test]
fn every_principle_of_every_source_is_read_whole() {
    let shelves = [
        rust_set(vec![principle("How to log", "With fields."), principle("How to name", "Well.")]),
        group_shelf(PrincipleGroupView { origin: PrincipleOrigin::Project, principles: vec![principle("How to divide", "By domain.")] }),
    ];

    let said = every_text(&shelves);

    assert_eq!(
        said,
        "# How to log\nRust, topic Errors\n\nWith fields.\n\n# How to name\nRust, topic Errors\n\nWell.\n\n\
         # How to divide\nThe project's own, topic Errors\n\nBy domain."
    );
}

#[test]
fn reading_whole_a_set_that_holds_nothing_says_so() {
    assert!(every_text(&[rust_set(Vec::new())]).contains("No principles yet."));
}
