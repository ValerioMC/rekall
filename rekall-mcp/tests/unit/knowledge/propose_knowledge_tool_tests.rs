use rekall_core::knowledge::{
    KnowledgeAction, KnowledgeChangeState, KnowledgeChangeStatus, KnowledgeChangeView, KnowledgeProposed, KnowledgeSubject, ProposedEdit, RecordedChange,
};
use rekall_kernel::{Id, Instant};
use serde_json::json;

use super::*;

fn change(title: &str, subject: KnowledgeSubject, action: KnowledgeAction) -> KnowledgeChangeView {
    let now = Instant::now();
    KnowledgeChangeView {
        id: Id::random(),
        project_id: Id::random(),
        subject,
        action,
        title: title.into(),
        before: None,
        after: None,
        reason: "because".into(),
        source_task_codes: vec!["VG-12".into()],
        state: KnowledgeChangeState::Pending, status: KnowledgeChangeStatus::Waiting, run_id: None,
        created_at: now,
        updated_at: now,
        decided_at: None,
        kept_at: None,
        reverted_at: None,
    }
}

#[test]
fn each_change_is_read_by_its_subject() {
    let sent = json!([
        { "subject": "Page", "action": "add", "title": "Monitoring", "area": "Operations", "body": "Grafana.", "reason": "new", "sources": ["VG-12"] },
        { "subject": "entry", "action": "REWRITE", "name": "Dashboard", "environment": "production", "note": "" },
        { "subject": "blueprint", "action": "rewrite", "body": "Short." },
        { "subject": "component", "action": "remove", "name": "api" }
    ]);

    let changes = changes_of(Some(&sent)).unwrap();

    assert_eq!((changes[0].reason.as_deref(), changes[0].sources.as_slice()), (Some("new"), ["VG-12".to_string()].as_slice()));
    let ProposedEdit::Page(page) = &changes[0].edit else { panic!("a page") };
    assert_eq!((page.action, page.title.as_deref(), page.area.as_deref()), (KnowledgeAction::Add, Some("Monitoring"), Some("Operations")));
    let ProposedEdit::Coordinate(entry) = &changes[1].edit else { panic!("an entry") };
    assert_eq!((entry.action, entry.note.as_deref(), entry.address.as_deref()), (KnowledgeAction::Rewrite, Some(""), None));
    assert!(matches!(changes[2].edit, ProposedEdit::Blueprint(_)));
    assert!(matches!(changes[3].edit, ProposedEdit::Component(_)));
}

#[test]
fn a_list_may_arrive_as_text_and_an_absent_one_is_empty() {
    let text = json!("[\"VG-12\",\"VG-30\"]");

    assert_eq!(list_of::<String>(Some(&text), "covered").unwrap(), ["VG-12", "VG-30"]);
    assert!(changes_of(None).unwrap().is_empty());
}

#[test]
fn an_unknown_subject_action_or_field_is_refused() {
    for (sent, expected) in [
        (json!([{ "subject": "note", "action": "add" }]), "'subject' is page, entry, blueprint or component"),
        (json!([{ "subject": "page", "action": "delete" }]), "'action' is add, rewrite or remove"),
        (json!([{ "subject": "page", "action": "rewrite", "newTitle": "x" }]), "unknown field `newTitle`"),
        (json!("not json"), "'changes' is not the list expected"),
    ] {
        let Err(ToolError::Illegal(message)) = changes_of(Some(&sent)) else { panic!("{sent} was accepted") };
        assert!(message.contains(expected), "{message}");
    }
}

#[test]
fn the_answer_says_nothing_changed_and_lists_what_is_waiting() {
    let monitoring = change("Monitoring", KnowledgeSubject::Page, KnowledgeAction::Add);
    let older = change("Dashboard (production)", KnowledgeSubject::Coordinate, KnowledgeAction::Remove);
    let proposed = KnowledgeProposed {
        project_anchor: "project:vega".into(),
        recorded: vec![RecordedChange { change: monitoring.clone(), replaced: true }],
        waiting: vec![older, monitoring],
        covered: vec!["VG-12".into()],
    };

    assert_eq!(
        report(&proposed),
        "Nothing in the knowledge base of `project:vega` changed: a person accepts or rejects each change in the console.\n\
         Recorded now: 1 change, 1 in place of a waiting one.\n\
         Waiting for review (2):\n\
         - remove entry \"Dashboard (production)\", from VG-12\n\
         - add page \"Monitoring\", from VG-12 (this call)\n\
         Marked read: VG-12."
    );
}
