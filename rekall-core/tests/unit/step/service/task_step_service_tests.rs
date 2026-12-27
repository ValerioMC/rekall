use rekall_kernel::Instant;
use rekall_store::{company, project, task, task_step, ProjectStatus, SessionProvider};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::EventBus;

struct World {
    service: TaskStepService,
    events: EventBus,
    task_id: Id,
    database: sea_orm::DatabaseConnection,
}

async fn world(states: &[TaskStepState]) -> World {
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
    for (position, state) in states.iter().enumerate() {
        let mut step = task_step::Model::new(task.id, format!("Step {position}"), position as i32, now);
        step.mark_state(*state);
        step.into_active_model().insert(&database.conn).await.unwrap();
    }
    let events = EventBus::new();
    let ctx = Ctx::new(database.conn.clone(), events.clone());
    let service = TaskStepService::new(ctx.clone(), TimeEntryService::new(ctx));
    World { service, events, task_id: task.id, database: database.conn.clone() }
}

async fn states_of(world: &World) -> Vec<TaskStepState> {
    world.service.find_by_task(world.task_id).await.unwrap().into_iter().map(|step| step.state).collect()
}

fn announced_checklists(feed: &mut tokio::sync::broadcast::Receiver<crate::events::PublishedEvent>) -> usize {
    std::iter::from_fn(|| feed.try_recv().ok()).filter(|event| event.downcast::<StepStreamEvent>().is_some()).count()
}

#[tokio::test]
async fn releasing_a_tasks_running_steps_reopens_each_one_and_leaves_the_others() {
    use TaskStepState::{Claimed, Done, Draft, Open, Running};
    let world = world(&[Done, Claimed, Running, Open, Running, Draft]).await;
    let mut feed = world.events.subscribe();

    world.service.release_all_running(world.task_id).await.unwrap();

    assert_eq!(states_of(&world).await, [Done, Claimed, Open, Open, Open, Draft]);
    assert_eq!(announced_checklists(&mut feed), 1);
}

#[tokio::test]
async fn releasing_a_task_with_nothing_running_announces_nothing() {
    let world = world(&[TaskStepState::Claimed, TaskStepState::Open]).await;
    let mut feed = world.events.subscribe();

    world.service.release_all_running(world.task_id).await.unwrap();

    assert_eq!(announced_checklists(&mut feed), 0);
}

async fn planned_from(world: &World, provider: SessionProvider) {
    let task = rekall_store::repository::task::require(&world.database, world.task_id).await.unwrap();
    task::Model { last_work_provider: Some(provider), ..task }.into_active_model().reset_all().update(&world.database).await.unwrap();
}

async fn providers_of(world: &World) -> Vec<Option<SessionProvider>> {
    world.service.find_by_task(world.task_id).await.unwrap().into_iter().map(|step| step.session_provider).collect()
}

#[tokio::test]
async fn a_step_proposed_that_opens_a_session_takes_the_provider_that_planned_it() {
    let world = world(&[]).await;
    planned_from(&world, SessionProvider::Codex).await;

    for (title, starts_session) in [("First", false), ("Joins", false), ("Opens", true)] {
        world.service.propose(Some("vega"), "alpha", NewStep { starts_session, ..NewStep::titled(title, None) }, Staging::Draft).await.unwrap();
    }

    assert_eq!(providers_of(&world).await, [Some(SessionProvider::Codex), None, Some(SessionProvider::Codex)]);
}

#[tokio::test]
async fn a_step_proposed_on_a_task_no_session_has_worked_has_no_provider() {
    let world = world(&[]).await;

    world.service.propose(Some("vega"), "alpha", NewStep::titled("First", None), Staging::Draft).await.unwrap();

    assert_eq!(providers_of(&world).await, [None]);
}

#[tokio::test]
async fn a_step_added_by_hand_takes_the_same_default() {
    let world = world(&[]).await;
    planned_from(&world, SessionProvider::Claude).await;

    world.service.add(world.task_id, NewStep::titled("First", None)).await.unwrap();
    world.service.add(world.task_id, NewStep { starts_session: true, ..NewStep::titled("Second", None) }).await.unwrap();
    world.service.add(world.task_id, NewStep::titled("Third", None)).await.unwrap();

    assert_eq!(providers_of(&world).await, [Some(SessionProvider::Claude), Some(SessionProvider::Claude), None]);
}

fn guide_and_detail(step: &TaskStepView) -> (Option<&str>, Option<&str>) {
    (step.guide_markdown.as_deref(), step.body_markdown.as_deref())
}

#[tokio::test]
async fn a_proposed_step_keeps_its_guide_apart_from_its_detail() {
    let world = world(&[]).await;
    let step = NewStep { guide_markdown: Some("Totals feed the report header"), ..NewStep::titled("Aggregate", Some("Sum by month")) };

    let proposed = world.service.propose(Some("vega"), "alpha", step, Staging::Ready).await.unwrap();

    assert_eq!(guide_and_detail(&proposed.step), (Some("Totals feed the report header"), Some("Sum by month")));
}

#[tokio::test]
async fn a_rewrite_changes_only_the_side_it_is_given() {
    let world = world(&[]).await;
    let step = NewStep { guide_markdown: Some("Why"), ..NewStep::titled("Aggregate", Some("How")) };
    world.service.propose(Some("vega"), "alpha", step, Staging::Ready).await.unwrap();

    let guided = world.service.rewrite(Some("vega"), "alpha", Some("1"), StepRewrite { guide_markdown: Some("Why, again"), ..StepRewrite::default() }).await.unwrap();
    let detailed = world.service.rewrite(Some("vega"), "alpha", Some("1"), StepRewrite { body_markdown: Some("How, again"), ..StepRewrite::default() }).await.unwrap();

    assert_eq!(guide_and_detail(&guided), (Some("Why, again"), Some("How")));
    assert_eq!(guide_and_detail(&detailed), (Some("Why, again"), Some("How, again")));
}

#[tokio::test]
async fn a_console_edit_with_an_empty_guide_clears_it_and_keeps_the_detail() {
    let world = world(&[]).await;
    let step = NewStep { guide_markdown: Some("Why"), ..NewStep::titled("Aggregate", Some("How")) };
    let added = world.service.add(world.task_id, step).await.unwrap();

    let edited = world.service.edit(added.id, StepEdit { guide_markdown: Some("  "), ..StepEdit::default() }).await.unwrap();

    assert_eq!(guide_and_detail(&edited), (None, Some("How")));
}

#[tokio::test]
async fn sending_a_claim_back_and_undoing_it_leaves_the_guide_in_place() {
    let world = world(&[TaskStepState::Claimed]).await;
    let claimed = world.service.find_by_task(world.task_id).await.unwrap().remove(0);
    let guided = world.service.edit(claimed.id, StepEdit { guide_markdown: Some("Why"), body_markdown: Some("How"), ..StepEdit::default() }).await.unwrap();

    let sent_back = world.service
        .decide_claim(guided.id, ClaimDecision::SendBack { revision: guided.updated_at, feedback: Some("Group by week".into()) })
        .await
        .unwrap();
    let undo = ClaimDecision::Undo { revision: sent_back.updated_at, outcome: ReviewOutcome::SentBack, claimed_at: guided.claimed_at, running_at: guided.running_at };
    let restored = world.service.decide_claim(guided.id, undo).await.unwrap();

    assert_eq!(guide_and_detail(&sent_back), (Some("Why"), Some("Group by week")));
    assert_eq!(guide_and_detail(&restored), (Some("Why"), Some("How")));
}

async fn enable_live_preview(world: &World) {
    let task = rekall_store::repository::task::require(&world.database, world.task_id).await.unwrap();
    project::ActiveModel { id: sea_orm::Set(task.project_id), live_preview: sea_orm::Set(true), ..Default::default() }
        .update(&world.database)
        .await
        .unwrap();
}

#[tokio::test]
async fn waiting_mockup_refuses_claims_and_starting_other_steps_but_not_console_edits() {
    let world = world(&[TaskStepState::Running, TaskStepState::Open]).await;
    enable_live_preview(&world).await;
    let steps = world.service.find_by_task(world.task_id).await.unwrap();
    let reviews = MockupReviewService::new(Ctx::new(world.database.clone(), world.events.clone()));
    let rev = Id::random();
    reviews.mark_waiting(world.task_id, rev).await.unwrap();

    assert!(matches!(world.service.transition(Some("vega"), "alpha", Some("1"), TaskStepState::Claimed).await, Err(RekallError::Conflict(_))));
    assert!(matches!(world.service.transition(Some("vega"), "alpha", Some("2"), TaskStepState::Claimed).await, Err(RekallError::Conflict(_))));
    assert!(matches!(world.service.transition(Some("vega"), "alpha", Some("2"), TaskStepState::Running).await, Err(RekallError::Conflict(_))));
    assert!(world.service.transition(Some("vega"), "alpha", Some("1"), TaskStepState::Running).await.is_ok());

    // Console actions by a person remain unaffected.
    let edited = world.service.edit(steps[0].id, StepEdit { done: Some(true), ..StepEdit::default() }).await.unwrap();
    assert_eq!(edited.state, TaskStepState::Done);

    // Approving lifts the hold for sessions.
    reviews.mark_approved(world.task_id, rev, "/tmp/approved".into()).await.unwrap();
    let claimed = world.service.transition(Some("vega"), "alpha", Some("2"), TaskStepState::Claimed).await.unwrap();
    assert_eq!(claimed.state, TaskStepState::Claimed);
}

#[tokio::test]
async fn waiting_mockup_without_running_step_allows_starting_any_step_but_refuses_claims() {
    let world = world(&[TaskStepState::Open, TaskStepState::Open]).await;
    enable_live_preview(&world).await;
    let reviews = MockupReviewService::new(Ctx::new(world.database.clone(), world.events.clone()));
    reviews.mark_waiting(world.task_id, Id::random()).await.unwrap();

    assert!(world.service.transition(Some("vega"), "alpha", Some("2"), TaskStepState::Running).await.is_ok());
    assert!(matches!(world.service.transition(Some("vega"), "alpha", Some("2"), TaskStepState::Claimed).await, Err(RekallError::Conflict(_))));
}
