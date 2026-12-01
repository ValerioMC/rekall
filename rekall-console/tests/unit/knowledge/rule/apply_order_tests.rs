use rekall_kernel::{Id, Instant};
use rekall_store::{KnowledgeChangeState, SourceTasks};

use super::*;

fn change(action: KnowledgeAction, subject: KnowledgeSubject) -> knowledge_change::Model {
    let now = Instant::now();
    knowledge_change::Model {
        id: Id::random(), project_id: Id::random(), subject, action, target_key: "x".into(), before_snapshot: None, after_snapshot: None,
        reason: "x".into(), source_task_codes: SourceTasks::default(), state: KnowledgeChangeState::Pending, created_at: now,
        updated_at: now, decided_at: None, run_id: None, kept_at: None, reverted_at: None,
    }
}

#[test]
fn pages_come_before_entries_then_the_rest_and_removals_last() {
    use KnowledgeAction::{Add, Remove, Rewrite};
    use KnowledgeSubject::{Blueprint, Component, Coordinate, Page};
    let mut batch = [
        change(Remove, Page),
        change(Rewrite, Blueprint),
        change(Remove, Coordinate),
        change(Add, Coordinate),
        change(Remove, Component),
        change(Rewrite, Page),
        change(Rewrite, Component),
        change(Add, Page),
    ];

    batch.sort_by_key(rank);

    let applied: Vec<(KnowledgeAction, KnowledgeSubject)> = batch.iter().map(|change| (change.action, change.subject)).collect();
    assert_eq!(
        applied,
        [
            (Rewrite, Page), (Add, Page), (Add, Coordinate), (Rewrite, Blueprint), (Rewrite, Component),
            (Remove, Coordinate), (Remove, Component), (Remove, Page),
        ]
    );
}
