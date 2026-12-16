use rekall_kernel::Instant;
use rekall_store::{company, project, task, ProjectStatus, TaskStepState};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::timeentry::TimeEntryService;
use crate::EventBus;

struct World {
    bindings: StepBindingService,
    steps: Vec<task_step::Model>,
}

struct Line {
    state: TaskStepState,
    starts_session: bool,
    provider: Option<SessionProvider>,
}

fn line(state: TaskStepState, starts_session: bool, provider: Option<SessionProvider>) -> Line {
    Line { state, starts_session, provider }
}

async fn world(lines: &[Line]) -> World {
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
    let mut steps = Vec::new();
    for (position, line) in lines.iter().enumerate() {
        let mut step = task_step::Model::new(task.id, format!("Step {position}"), position as i32, now);
        step.mark_state(line.state);
        step.starts_session = line.starts_session;
        step.session_provider = line.provider;
        steps.push(step.clone().into_active_model().insert(&database.conn).await.unwrap());
    }
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let bindings = StepBindingService::new(ctx.clone(), TaskStepService::new(ctx.clone(), TimeEntryService::new(ctx)));
    World { bindings, steps }
}

fn providers(checklist: &[TaskStepView]) -> Vec<Option<SessionProvider>> {
    checklist.iter().map(|step| step.session_provider).collect()
}

use SessionProvider::{Claude, Codex};
use TaskStepState::{Claimed, Open, Running};

#[tokio::test]
async fn the_provider_is_stored_on_the_step_that_opens_the_session() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, false, None), line(Open, true, Some(Codex)), line(Open, false, None)]).await;

    let checklist = world.bindings.choose_session_provider(world.steps[2].id, Claude).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Codex), None, Some(Claude), None]);
}

#[tokio::test]
async fn the_first_step_of_the_checklist_is_an_opener_without_asking_for_it() {
    let world = world(&[line(Open, false, None), line(Open, false, None)]).await;

    let checklist = world.bindings.choose_session_provider(world.steps[0].id, Claude).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Claude), None]);
}

#[tokio::test]
async fn a_step_that_joins_the_session_above_refuses_a_provider() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, false, None)]).await;

    let refusal = world.bindings.choose_session_provider(world.steps[1].id, Claude).await.unwrap_err();

    assert!(refusal.to_string().contains("joins the session above"), "{refusal}");
}

#[tokio::test]
async fn a_session_with_a_step_running_claimed_or_done_refuses_a_new_provider() {
    for started in [Running, Claimed, TaskStepState::Done] {
        let world = world(&[line(Open, false, Some(Codex)), line(Open, true, Some(Codex)), line(started, false, None)]).await;

        let refusal = world.bindings.choose_session_provider(world.steps[1].id, Claude).await.unwrap_err();

        assert!(refusal.to_string().contains("has started"), "{started:?}: {refusal}");
    }
}

#[tokio::test]
async fn a_started_session_does_not_block_the_sessions_after_it() {
    let world = world(&[line(Claimed, false, Some(Codex)), line(Open, true, Some(Codex))]).await;

    let checklist = world.bindings.choose_session_provider(world.steps[1].id, Claude).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Codex), Some(Claude)]);
}

#[tokio::test]
async fn choosing_the_provider_the_session_already_has_changes_nothing() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, true, Some(Claude))]).await;
    let before = world.steps[1].updated_at;

    let checklist = world.bindings.choose_session_provider(world.steps[1].id, Claude).await.unwrap();

    assert_eq!(checklist[1].updated_at, before);
}

#[tokio::test]
async fn a_session_cut_from_a_step_starts_on_the_provider_of_the_session_it_was_cut_from() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, false, None), line(Open, false, None)]).await;

    let checklist = world.bindings.begin_session(world.steps[2].id, true).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Codex), None, Some(Codex)]);
}

#[tokio::test]
async fn a_session_cut_inside_a_session_on_another_provider_takes_that_providers() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, true, Some(Claude)), line(Open, false, None), line(Open, false, None)]).await;

    let checklist = world.bindings.begin_session(world.steps[3].id, true).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Codex), Some(Claude), None, Some(Claude)]);
}

#[tokio::test]
async fn a_step_that_joins_the_session_above_drops_its_own_provider() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, true, Some(Claude))]).await;

    let checklist = world.bindings.begin_session(world.steps[1].id, false).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Codex), None]);
}

#[tokio::test]
async fn a_step_that_already_opens_a_session_keeps_its_provider_when_asked_to_open_one() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, true, Some(Claude))]).await;

    let checklist = world.bindings.begin_session(world.steps[1].id, true).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Codex), Some(Claude)]);
}

#[tokio::test]
async fn the_first_step_keeps_its_provider_whatever_it_is_asked_to_join() {
    let world = world(&[line(Open, false, Some(Codex)), line(Open, false, None)]).await;

    let checklist = world.bindings.begin_session(world.steps[0].id, false).await.unwrap();

    assert_eq!(providers(&checklist), [Some(Codex), None]);
}
