use rekall_kernel::Instant;
use rekall_store::{company, project, task_step, ProjectStatus, TaskStepState, WrapupAuthor};
use sea_orm::{ActiveModelTrait, DatabaseConnection, IntoActiveModel};

use super::*;

fn at(seconds: i64) -> Instant {
    Instant::from_epoch_millis(1_700_000_000_000 + seconds * 1000).unwrap()
}

fn a_wrapup(task_id: Id, written: Instant) -> wrapup::Model {
    wrapup::Model {
        id: Id::random(), task_id, body_markdown: "Metrics are scraped.".into(), written_by: WrapupAuthor::Claude, created_at: written,
        updated_at: written,
    }
}

fn a_step(task_id: Id, state: TaskStepState) -> task_step::Model {
    task_step::Model {
        id: Id::random(), task_id, title: "Step".into(), guide_markdown: None, body_markdown: None, state, running_at: None, claimed_at: None, done_at: None,
        position: 0, passes_json: "[]".into(), flow_x: None, flow_y: None, max_visits: None, starts_session: false, session_provider: None, connection_id: None,
        created_at: at(0), updated_at: at(0),
    }
}

fn a_task(status: TaskStatus) -> task::Model {
    let mut task = task::Model::new("monitor".into(), "Monitor".into(), Id::random(), at(0));
    task.status = status;
    task
}

fn read(task_id: Id, when: Instant) -> knowledge_coverage::Model {
    knowledge_coverage::Model { task_id, covered_at: when }
}

#[test]
fn a_task_is_executed_once_done_wrapped_up_or_with_a_claimed_or_done_step() {
    let todo = a_task(TaskStatus::Todo);

    assert!(executed(&a_task(TaskStatus::Done), None, &[]));
    assert!(executed(&todo, Some(&a_wrapup(todo.id, at(1))), &[]));
    assert!(executed(&todo, None, &[a_step(todo.id, TaskStepState::Claimed)]));
    assert!(executed(&todo, None, &[a_step(todo.id, TaskStepState::Done)]));
}

#[test]
fn a_task_with_only_untouched_or_running_steps_is_not_executed() {
    let todo = a_task(TaskStatus::InProgress);
    let steps = [a_step(todo.id, TaskStepState::Draft), a_step(todo.id, TaskStepState::Open), a_step(todo.id, TaskStepState::Running)];

    assert!(!executed(&todo, None, &steps));
}

#[test]
fn a_task_never_read_is_due_and_a_read_one_is_not() {
    let task_id = Id::random();

    assert!(due(None, None));
    assert!(!due(None, Some(&read(task_id, at(5)))));
    assert!(!due(Some(&a_wrapup(task_id, at(1))), Some(&read(task_id, at(5)))));
}

#[test]
fn a_wrapup_written_after_the_read_makes_the_task_due_again() {
    let task_id = Id::random();

    assert!(due(Some(&a_wrapup(task_id, at(9))), Some(&read(task_id, at(5)))));
}

#[tokio::test]
async fn a_project_counts_its_executed_tasks_and_lists_the_due_ones_oldest_first() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: at(0), updated_at: at(0) };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false,
        knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: "VG".into(), company_id: company.id, created_at: at(0), updated_at: at(0),
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    let newer = stored(db, vega.id, 2, TaskStatus::Done).await;
    let older = stored(db, vega.id, 1, TaskStatus::Done).await;
    let covered = stored(db, vega.id, 3, TaskStatus::Done).await;
    stored(db, vega.id, 4, TaskStatus::Todo).await;
    repo::knowledge_coverage::cover(db, covered.id, at(10)).await.unwrap();

    let coverage = of_project(db, vega.id).await.unwrap();

    assert_eq!(coverage.counts, KnowledgeCoverageView { executed: 3, covered: 1, due: 2 });
    assert_eq!(coverage.due.iter().map(|task| task.id).collect::<Vec<_>>(), [older.id, newer.id]);
}

async fn stored(db: &DatabaseConnection, project_id: Id, number: i32, status: TaskStatus) -> task::Model {
    let mut task = task::Model::new(format!("task-{number}"), "Task".into(), project_id, at(number.into()));
    task.assign_code("VG", number);
    task.status = status;
    task.clone().into_active_model().insert(db).await.unwrap();
    task
}
