use rekall_kernel::Instant;
use rekall_store::{company, project, task, task_step, ProjectStatus, SessionProvider, TaskStepState};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::EventBus;

struct Line {
    state: TaskStepState,
    starts_session: bool,
    provider: Option<SessionProvider>,
}

fn line(state: TaskStepState, starts_session: bool, provider: Option<SessionProvider>) -> Line {
    Line { state, starts_session, provider }
}

async fn work_of(lines: &[Line]) -> TaskWork {
    let database = rekall_store::open_in_memory().await.unwrap();
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&database.conn).await.unwrap();
    let project = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(),
        description: None, blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: String::new(), company_id: company.id,
        created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(&database.conn).await.unwrap();
    let task = task::Model::new("alpha".into(), "Alpha".into(), project.id, now);
    task.clone().into_active_model().insert(&database.conn).await.unwrap();
    for (position, line) in lines.iter().enumerate() {
        let mut step = task_step::Model::new(task.id, format!("Step {position}"), position as i32, now);
        step.mark_state(line.state);
        step.starts_session = line.starts_session;
        step.session_provider = line.provider;
        step.into_active_model().insert(&database.conn).await.unwrap();
    }
    TaskWorkService::new(Ctx::new(database.conn.clone(), EventBus::new())).read(task.id).await.unwrap()
}

use SessionProvider::{Claude, Codex};
use TaskStepState::{Claimed, Open};

#[tokio::test]
async fn the_next_session_carries_the_provider_stored_on_its_opener() {
    let work = work_of(&[line(Claimed, false, Some(Codex)), line(Open, true, Some(Claude)), line(Open, false, None)]).await;

    assert_eq!(work.next_session_provider, Some(Claude));
    assert!(work.next_opens_session);
}

#[tokio::test]
async fn a_next_step_that_joins_the_running_session_reads_the_provider_of_that_sessions_opener() {
    let work = work_of(&[line(Claimed, false, Some(Codex)), line(Open, false, None)]).await;

    assert_eq!(work.next_session_provider, Some(Codex));
    assert!(!work.next_opens_session);
}

#[tokio::test]
async fn a_session_with_no_stored_provider_leaves_the_provider_to_the_running_one() {
    let work = work_of(&[line(Claimed, false, None), line(Open, true, None)]).await;

    assert_eq!(work.next_session_provider, None);
}

#[tokio::test]
async fn a_task_with_no_checklist_has_no_next_session_provider() {
    assert_eq!(work_of(&[]).await.next_session_provider, None);
}
