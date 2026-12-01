use rekall_core::knowledge::{KnowledgeChangeState, KnowledgeChangeStatus, KnowledgeChangeView, KnowledgeSubject, RecordedChange};
use rekall_kernel::{Id, Instant};

use super::*;

fn waiting(action: KnowledgeAction, replaced: bool) -> WaitingWrite {
    let change = KnowledgeChangeView {
        id: Id::random(), project_id: Id::random(), subject: KnowledgeSubject::Page, action, title: "Deployment".into(), before: None,
        after: None, reason: "Written by a session.".into(), source_task_codes: Vec::new(), state: KnowledgeChangeState::Pending, status: KnowledgeChangeStatus::Waiting, run_id: None,
        created_at: Instant::now(), updated_at: Instant::now(), decided_at: None, kept_at: None, reverted_at: None,
    };
    WaitingWrite { project_anchor: "project:vega".into(), recorded: RecordedChange { change, replaced } }
}

#[test]
fn a_waiting_write_says_nothing_was_changed_and_what_waits() {
    let said = waiting_write_text(&waiting(KnowledgeAction::Add, false));

    assert!(said.contains("`project:vega` reviews what sessions write, so nothing was changed"), "{said}");
    assert!(said.contains("a new page \"Deployment\" waits in the console"), "{said}");
    assert!(!said.contains("took the place"), "{said}");
}

#[test]
fn a_waiting_write_that_replaced_another_says_so() {
    let said = waiting_write_text(&waiting(KnowledgeAction::Rewrite, true));

    assert!(said.contains("a rewrite of the page \"Deployment\""), "{said}");
    assert!(said.contains("took the place of the change already waiting"), "{said}");
}
