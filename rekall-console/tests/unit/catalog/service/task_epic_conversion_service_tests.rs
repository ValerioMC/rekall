use rekall_kernel::Instant;
use rekall_store::{commit_reference, company, document, project, task_step, DocumentContextMode, ProjectStatus, TaskStatus, TaskStepState};
use rekall_core::queue::RunQueueService;
use rekall_core::{EventBus, Services};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::catalog::{TaskCommand, TaskService};
use crate::dependency::{TaskDependencyCommand, TaskDependencyService};

struct World {
    ctx: Ctx,
    tasks: TaskService,
    conversion: TaskEpicConversionService,
    dependencies: TaskDependencyService,
    steps: rekall_core::step::TaskStepService,
    project_id: Id,
}

async fn world() -> World {
    let database = rekall_store::open_in_memory().await.unwrap();
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&database.conn).await.unwrap();
    let project = project::Model {
        id: Id::random(),
        label: "app".into(),
        title: "app".into(),
        status: ProjectStatus::Active,
        icon: "folder".into(),
        description: None,
        blueprint_markdown: None,
        repo_folder: None,
        auto_commit: false,
        main_branch: None,
        pull_request_flow: false,
        knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false,
        task_key: "AP".into(),
        company_id: company.id,
        created_at: now,
        updated_at: now,
    };
    project.clone().into_active_model().insert(&database.conn).await.unwrap();
    let services = Services::new(ctx.clone(), std::sync::Arc::new(rekall_core::check::ScriptedCheckRunner::new()));
    let tasks = TaskService::new(ctx.clone(), services.review.clone(), services.time_entries.clone());
    World {
        conversion: TaskEpicConversionService::new(ctx.clone(), tasks.clone(), services.time_entries.clone()),
        tasks,
        dependencies: TaskDependencyService::new(ctx.clone(), RunQueueService::new(ctx.clone())),
        steps: services.steps.clone(),
        project_id: project.id,
        ctx,
    }
}

async fn task_in(world: &World, label: &str, kind: TaskKind, epic_id: Option<Id>) -> TaskView {
    let command = TaskCommand {
        label: Some(label.into()),
        title: Some(label.into()),
        description: Some(format!("About {label}")),
        status: Some(TaskStatus::InProgress),
        project_id: Some(world.project_id),
        kind: Some(kind),
        epic_id,
        ..TaskCommand::default()
    };
    world.tasks.create(command).await.unwrap()
}

#[tokio::test]
async fn the_task_keeps_its_title_status_and_description_as_an_epic() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;

    let epic = world.conversion.convert(task.id).await.unwrap();

    assert_eq!(epic.kind, TaskKind::Epic);
    assert_eq!(epic.code, task.code);
    assert_eq!(epic.status, TaskStatus::InProgress);
    assert_eq!(epic.description.as_deref(), Some("About handoff"));
}

async fn step_in(world: &World, task_id: Id, position: i32, title: &str, detail: Option<&str>, state: TaskStepState) -> task_step::Model {
    let mut step = task_step::Model::new(task_id, title.into(), position, Instant::now());
    step.body_markdown = detail.map(str::to_string);
    step.state = state;
    step.clone().into_active_model().insert(&world.ctx.db).await.unwrap();
    step
}

async fn commit_in(world: &World, task_id: Id, step_id: Option<Id>, hash: &str) -> commit_reference::Model {
    let reference = commit_reference::Model {
        id: Id::random(),
        task_id,
        step_id,
        component_id: None,
        commit_hash: hash.into(),
        comment: format!("subject of {hash}"),
        diff: Some(format!("diff of {hash}")),
        in_context: true,
        created_at: Instant::now(),
    };
    reference.clone().into_active_model().insert(&world.ctx.db).await.unwrap();
    reference
}

async fn children_of(world: &World, epic_id: Id) -> Vec<task::Model> {
    let mut children = repo::task::list_children_of(&world.ctx.db, epic_id).await.unwrap();
    children.sort_by_key(|child| child.number);
    children
}

async fn plan_of_five_states(world: &World, task_id: Id) -> Vec<task_step::Model> {
    vec![
        step_in(world, task_id, 0, "Draft it", None, TaskStepState::Draft).await,
        step_in(world, task_id, 1, "Publish settings", Some("## Settings\n\nShip **them**."), TaskStepState::Claimed).await,
        step_in(world, task_id, 2, "Review output", None, TaskStepState::Done).await,
        step_in(world, task_id, 3, "Update the guide", None, TaskStepState::Open).await,
        step_in(world, task_id, 4, "Run the checks", None, TaskStepState::Running).await,
    ]
}

#[tokio::test]
async fn a_step_with_a_guide_becomes_a_task_described_by_its_guide_then_its_detail() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    let mut guided = step_in(&world, task.id, 0, "Publish settings", Some("Ship them."), TaskStepState::Open).await;
    guided.guide_markdown = Some("Settings reach every client.".into());
    guided.into_active_model().reset_all().update(&world.ctx.db).await.unwrap();
    step_in(&world, task.id, 1, "Nothing written", None, TaskStepState::Open).await;

    let epic = world.conversion.convert(task.id).await.unwrap();

    let children = children_of(&world, epic.id).await;
    assert_eq!(children[0].description.as_deref(), Some("Settings reach every client.\n\n---\n\nShip them."));
    assert_eq!(children[1].description, None);
}

#[tokio::test]
async fn every_step_becomes_a_task_of_the_epic_in_plan_order_with_its_title_and_detail() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    plan_of_five_states(&world, task.id).await;

    let epic = world.conversion.convert(task.id).await.unwrap();

    let children = children_of(&world, epic.id).await;
    let titles: Vec<&str> = children.iter().map(|child| child.title.as_str()).collect();
    assert_eq!(titles, ["Draft it", "Publish settings", "Review output", "Update the guide", "Run the checks"]);
    assert_eq!(children[1].description.as_deref(), Some("## Settings\n\nShip **them**."));
    assert!(children.iter().all(|child| child.kind == TaskKind::Task && child.project_id == world.project_id));
    assert!(world.steps.find_by_task(task.id).await.unwrap().is_empty());
}

#[tokio::test]
async fn claimed_and_approved_steps_are_done_and_the_others_are_in_progress() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    plan_of_five_states(&world, task.id).await;

    let epic = world.conversion.convert(task.id).await.unwrap();

    let statuses: Vec<TaskStatus> = children_of(&world, epic.id).await.iter().map(|child| child.status).collect();
    assert_eq!(
        statuses,
        [TaskStatus::InProgress, TaskStatus::Done, TaskStatus::Done, TaskStatus::InProgress, TaskStatus::InProgress]
    );
}

#[tokio::test]
async fn the_notes_stay_on_the_epic() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    plan_of_five_states(&world, task.id).await;
    let note = document::Model {
        id: Id::random(),
        task_id: task.id,
        position: 0,
        title: "Solution".into(),
        kind: "notes".into(),
        body_markdown: "Why".into(),
        source_path: None,
        context_mode: DocumentContextMode::Full,
        created_at: Instant::now(),
        updated_at: Instant::now(),
    };
    note.clone().into_active_model().insert(&world.ctx.db).await.unwrap();

    let epic = world.conversion.convert(task.id).await.unwrap();

    let kept = repo::document::documents_of_task(&world.ctx.db, epic.id).await.unwrap();
    assert_eq!(kept.iter().map(|document| document.id).collect::<Vec<_>>(), [note.id]);
}

#[tokio::test]
async fn a_step_commit_moves_to_its_task_with_everything_it_carried_and_a_task_commit_is_deleted() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    let steps = plan_of_five_states(&world, task.id).await;
    let on_step = commit_in(&world, task.id, Some(steps[1].id), "abc123").await;
    let on_task = commit_in(&world, task.id, None, "def456").await;

    let preview = world.conversion.preview(task.id).await.unwrap();
    let epic = world.conversion.convert(task.id).await.unwrap();

    assert_eq!((preview.commits, preview.step_commits), (2, 1));
    let children = children_of(&world, epic.id).await;
    let moved = repo::commit_reference::find_by_id(&world.ctx.db, on_step.id).await.unwrap().unwrap();
    assert_eq!(moved, commit_reference::Model { task_id: children[1].id, step_id: None, ..on_step });
    assert!(repo::commit_reference::find_by_id(&world.ctx.db, on_task.id).await.unwrap().is_none());
    assert!(repo::commit_reference::list_of_task(&world.ctx.db, epic.id).await.unwrap().is_empty());
}

#[tokio::test]
async fn the_preview_counts_claimed_and_approved_steps_apart() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    plan_of_five_states(&world, task.id).await;

    let preview = world.conversion.preview(task.id).await.unwrap();

    assert_eq!((preview.steps, preview.steps_done, preview.steps_claimed), (5, 1, 1));
}

#[tokio::test]
async fn a_failing_child_write_rolls_back_the_epic_the_children_and_the_references() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    let first = step_in(&world, task.id, 0, "Publish settings", None, TaskStepState::Claimed).await;
    step_in(&world, task.id, 1, "", None, TaskStepState::Open).await;
    let on_step = commit_in(&world, task.id, Some(first.id), "abc123").await;

    let refused = world.conversion.convert(task.id).await;

    assert!(refused.is_err());
    let unchanged = repo::task::require(&world.ctx.db, task.id).await.unwrap();
    assert_eq!(unchanged.kind, TaskKind::Task);
    assert!(children_of(&world, task.id).await.is_empty());
    assert_eq!(world.steps.find_by_task(task.id).await.unwrap().len(), 2);
    let kept = repo::commit_reference::find_by_id(&world.ctx.db, on_step.id).await.unwrap().unwrap();
    assert_eq!((kept.task_id, kept.step_id), (task.id, Some(first.id)));
}

#[tokio::test]
async fn a_second_conversion_is_refused_and_adds_no_children() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    plan_of_five_states(&world, task.id).await;
    let epic = world.conversion.convert(task.id).await.unwrap();

    let refused = world.conversion.convert(task.id).await;

    assert!(matches!(refused, Err(RekallError::Conflict(_))));
    assert_eq!(children_of(&world, epic.id).await.len(), 5);
}

#[tokio::test]
async fn dependencies_on_both_sides_are_deleted() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    let before = task_in(&world, "schema", TaskKind::Task, None).await;
    let after = task_in(&world, "expiry", TaskKind::Task, None).await;
    world.dependencies.add(task.id, TaskDependencyCommand { depends_on_task_id: before.id }).await.unwrap();
    world.dependencies.add(after.id, TaskDependencyCommand { depends_on_task_id: task.id }).await.unwrap();

    let preview = world.conversion.preview(task.id).await.unwrap();
    world.conversion.convert(task.id).await.unwrap();

    assert_eq!((preview.waits_for, preview.needed_by), (1, 1));
    assert!(world.dependencies.list_of(task.id).await.unwrap().is_empty());
    assert!(world.dependencies.list_of(after.id).await.unwrap().is_empty());
}

#[tokio::test]
async fn the_task_leaves_the_epic_it_belonged_to() {
    let world = world().await;
    let parent = task_in(&world, "platform", TaskKind::Epic, None).await;
    let task = task_in(&world, "handoff", TaskKind::Task, Some(parent.id)).await;

    let preview = world.conversion.preview(task.id).await.unwrap();
    let epic = world.conversion.convert(task.id).await.unwrap();

    assert_eq!(preview.epic_code, Some(parent.code));
    assert_eq!(epic.epic_id, None);
}

#[tokio::test]
async fn an_epic_is_not_converted_again() {
    let world = world().await;
    let epic = task_in(&world, "platform", TaskKind::Epic, None).await;

    let refused = world.conversion.convert(epic.id).await;

    assert!(matches!(refused, Err(RekallError::Conflict(_))));
}

#[tokio::test]
async fn a_task_on_the_run_queue_is_not_converted() {
    let world = world().await;
    let task = task_in(&world, "handoff", TaskKind::Task, None).await;
    RunQueueService::new(world.ctx.clone()).add(task.id, Default::default()).await.unwrap();

    let refused = world.conversion.convert(task.id).await;

    assert!(world.conversion.preview(task.id).await.unwrap().queued);
    assert!(matches!(refused, Err(RekallError::Conflict(_))));
}
