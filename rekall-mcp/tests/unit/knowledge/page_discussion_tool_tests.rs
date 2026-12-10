use super::*;
use rekall_kernel::Id;
use serde_json::json;

#[test]
fn knowledge_page_discussion_accepts_one_typed_target_in_one_project() {
    let id = Id::random();
    for (kind, expected) in [
        ("page", PageDiscussionTarget::Page { id }),
        ("change", PageDiscussionTarget::Change { id }),
    ] {
        let input = json!({"anchors": "project:vega", "target": {"kind": kind, "id": id}});
        let (project, target) = discussion_target(&Arguments::of(Some(&input))).unwrap();
        assert_eq!(project, ProjectRef::bare("vega"));
        assert_eq!(target, expected);
    }
}

#[test]
fn knowledge_page_discussion_refuses_ambiguous_malformed_or_task_targets() {
    let id = Id::random();
    for input in [
        json!({"anchors": "project:vega"}),
        json!({"anchors": "project:vega", "target": {"kind": "page", "id": "not a UUID"}}),
        json!({"anchors": "project:vega", "target": {"kind": "page", "id": id, "changeId": id}}),
        json!({"anchors": "project:vega", "target": {"kind": "component", "id": id}}),
        json!({"anchors": "project:vega task:VG-12", "target": {"kind": "page", "id": id}}),
        json!({"anchors": "task:VG-12", "target": {"kind": "page", "id": id}}),
    ] {
        assert!(
            matches!(discussion_target(&Arguments::of(Some(&input))), Err(ToolError::Illegal(_))),
            "{input}"
        );
    }
}

#[test]
fn knowledge_page_discussion_refuses_non_string_submission_fields() {
    for field in ["anchors", "revision", "markdown", "reason"] {
        let input = json!({(field): 10});
        assert!(matches!(
            required_text(&Arguments::of(Some(&input)), field),
            Err(ToolError::Illegal(_))
        ));
    }
}

#[test]
fn knowledge_page_discussion_reports_stale_revisions_to_the_session() {
    assert!(
        matches!(discussion_error(RekallError::conflict("Reload the source.")), ToolError::Failure(message) if message == "Reload the source.")
    );
    assert!(matches!(
        discussion_error(RekallError::not_found("Page", Id::random())),
        ToolError::Failure(_)
    ));
    assert!(matches!(
        discussion_error(RekallError::illegal("A page needs markdown.")),
        ToolError::Illegal(_)
    ));
}
