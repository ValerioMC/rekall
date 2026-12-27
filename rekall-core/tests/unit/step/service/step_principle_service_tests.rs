use rekall_kernel::{Id, Instant, RekallError};
use rekall_store::repository as repo;
use rekall_store::{company, principle_set, project, project_principle_set, task, task_principle_set, ProjectStatus};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::flow::{FlowPlan, FlowProposalService, PlannedRoute, PlannedStep, StepLinkService, StepPlacementService};
use crate::principle::{PrincipleAuthoringService, PrincipleDraft, PrincipleHome};
use crate::step::{NewStep, Staging, StepEdit, StepRewrite, TaskStepService};
use crate::task::{TaskAuthoringService, TaskBrief};
use crate::timeentry::TimeEntryService;
use crate::{Ctx, EventBus, ProjectRef};

struct World {
    database: rekall_store::Database,
    steps: TaskStepService,
    flows: FlowProposalService,
    tasks: TaskAuthoringService,
    task_id: Id,
}

async fn world_following(homes: &[(&str, Option<&str>)]) -> World {
    let database = rekall_store::open_temporary().await.unwrap();
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let (project_id, task_id) = a_task(&database.conn).await;
    let authoring = PrincipleAuthoringService::new(ctx.clone());
    for (language, framework) in homes {
        let home = PrincipleHome::Set { language: language.to_string(), framework: framework.map(str::to_string), description: Some("How it is written.".into()) };
        let draft = PrincipleDraft { home, topic: "Errors".into(), title: "A rule".into(), body_markdown: "Do it.".into(), replace: false };
        authoring.write(draft).await.unwrap();
    }
    for set in repo::principle_set::list_oldest_first(&database.conn).await.unwrap().into_iter().filter(|set| !set.general) {
        project_principle_set::Model { project_id, set_id: set.id }.into_active_model().insert(&database.conn).await.unwrap();
    }
    let steps = TaskStepService::new(ctx.clone(), TimeEntryService::new(ctx.clone()));
    let links = StepLinkService::new(ctx.clone(), steps.clone());
    let flows = FlowProposalService::new(ctx.clone(), steps.clone(), links, StepPlacementService::new(ctx.clone(), steps.clone()));
    let tasks = TaskAuthoringService::new(ctx, steps.clone(), flows.clone());
    World { database, steps, flows, tasks, task_id }
}

async fn a_task(db: &sea_orm::DatabaseConnection) -> (Id, Id) {
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let project = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(),
        description: None, blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: false, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: "VG".into(), company_id: company.id,
        created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    let task = task::Model::new("alpha".into(), "Alpha".into(), project.id, now);
    task.clone().into_active_model().insert(db).await.unwrap();
    (project.id, task.id)
}

async fn rust_world() -> World {
    world_following(&[("Rust", None), ("Rust", Some("Axum"))]).await
}

fn named(names: &[&str]) -> Vec<String> {
    names.iter().map(|name| name.to_string()).collect()
}

fn step<'a>(title: &'a str, principles: Option<&'a [String]>) -> NewStep<'a> {
    NewStep { principles, ..NewStep::titled(title, None) }
}

fn planned(title: &str, principles: Option<&[&str]>) -> PlannedStep {
    PlannedStep { title: title.into(), guide: None, detail: None, routes: vec![], max_visits: None, starts_session: false, principles: principles.map(named) }
}

async fn propose(world: &World, new_step: NewStep<'_>) -> rekall_kernel::Result<Vec<String>> {
    Ok(world.steps.propose(Some("vega"), "alpha", new_step, Staging::Ready).await?.step.principles)
}

async fn names_of_each_step(world: &World) -> Vec<Vec<String>> {
    world.steps.find_by_task(world.task_id).await.unwrap().into_iter().map(|step| step.principles).collect()
}

async fn stored_rows(world: &World) -> usize {
    repo::task_principle_set::list_of_task(&world.database.conn, world.task_id).await.unwrap().len()
}

#[tokio::test]
async fn a_new_step_keeps_the_names_it_was_given_in_library_order() {
    let world = rust_world().await;

    let kept = propose(&world, step("Wire", Some(&named(&["axum", "rust", "General"])))).await.unwrap();

    assert_eq!(kept, ["Rust", "Rust/Axum"]);
    assert_eq!(names_of_each_step(&world).await, [["Rust", "Rust/Axum"]]);
}

#[tokio::test]
async fn an_edit_replaces_the_list_it_gives_and_keeps_the_one_it_leaves_out() {
    let world = rust_world().await;
    propose(&world, step("Wire", Some(&named(&["Rust"])))).await.unwrap();
    let axum = named(&["Rust/Axum"]);

    let kept = world.steps.rewrite(Some("vega"), "alpha", Some("1"), StepRewrite { title: Some("Route"), ..StepRewrite::default() }).await.unwrap();
    assert_eq!(kept.principles, ["Rust"]);

    let replaced = world.steps.rewrite(Some("vega"), "alpha", Some("1"), StepRewrite { principles: Some(&axum), ..StepRewrite::default() }).await.unwrap();
    assert_eq!(replaced.principles, ["Rust/Axum"]);

    let cleared = world.steps.edit(replaced.id, StepEdit { principles: Some(&[]), ..StepEdit::default() }).await.unwrap();
    assert!(cleared.principles.is_empty());
}

#[tokio::test]
async fn an_unknown_name_is_refused_and_leaves_no_step() {
    let world = rust_world().await;

    let refused = propose(&world, step("Wire", Some(&named(&["Vue"])))).await.unwrap_err();

    assert!(refused.to_string().contains("Rust, Rust/Axum"), "{refused}");
    assert!(names_of_each_step(&world).await.is_empty());
}

#[tokio::test]
async fn a_step_without_the_list_is_refused_where_the_project_follows_a_language() {
    let world = rust_world().await;

    let refused = propose(&world, step("Wire", None)).await.unwrap_err();

    assert!(matches!(refused, RekallError::IllegalArgument(_)));
    assert!(refused.to_string().contains("'Wire'"), "{refused}");
    assert!(refused.to_string().contains("Rust, Rust/Axum"), "{refused}");
    assert!(names_of_each_step(&world).await.is_empty());
}

#[tokio::test]
async fn an_empty_list_says_the_step_writes_no_code() {
    let world = rust_world().await;

    assert!(propose(&world, step("Write the notes", Some(&[]))).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_project_that_follows_no_language_asks_for_no_list() {
    let world = world_following(&[]).await;

    assert!(propose(&world, step("Wire", None)).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_plan_is_refused_whole_naming_every_step_without_the_list() {
    let world = rust_world().await;
    let onward = |to| vec![PlannedRoute { outcome: "done".into(), to: Some(to) }];
    let plan = FlowPlan::new(vec![
        PlannedStep { routes: onward(1), ..planned("One", Some(&["Rust"])) },
        PlannedStep { routes: onward(2), ..planned("Two", None) },
        planned("Three", None),
    ]);

    let refused = world.flows.propose(Some("vega"), "alpha", &plan, Staging::Draft).await.unwrap_err();

    assert!(refused.to_string().contains("'Two', 'Three'"), "{refused}");
    assert!(names_of_each_step(&world).await.is_empty());
}

#[tokio::test]
async fn a_replan_keeps_the_names_of_the_steps_that_stay_and_deletes_the_others() {
    let world = rust_world().await;
    let done = world.steps.propose(Some("vega"), "alpha", step("Built", Some(&named(&["Rust"]))), Staging::Ready).await.unwrap().step;
    propose(&world, step("Dropped", Some(&named(&["Rust/Axum"])))).await.unwrap();
    world.steps.edit(done.id, StepEdit { done: Some(true), ..StepEdit::default() }).await.unwrap();

    let plan = FlowPlan::new(vec![planned("Next", Some(&["Rust/Axum"]))]);
    world.flows.replan(Some("vega"), "alpha", &plan, Staging::Ready).await.unwrap();

    assert_eq!(names_of_each_step(&world).await, [["Rust"], ["Rust/Axum"]]);
    assert_eq!(stored_rows(&world).await, 2);
}

#[tokio::test]
async fn a_refused_replan_deletes_nothing() {
    let world = rust_world().await;
    propose(&world, step("Stays", Some(&named(&["Rust"])))).await.unwrap();

    let refused = world.flows.replan(Some("vega"), "alpha", &FlowPlan::new(vec![planned("Next", None)]), Staging::Ready).await;

    assert!(refused.is_err());
    assert_eq!(names_of_each_step(&world).await, [["Rust"]]);
}

#[tokio::test]
async fn a_task_created_with_a_step_without_the_list_is_not_created() {
    let world = rust_world().await;
    let brief = TaskBrief { title: Some("Report".into()), description: None, kind: rekall_store::TaskKind::Task, epic: None };

    let refused = world.tasks.create(&ProjectRef::bare("vega"), &brief, &FlowPlan::new(vec![planned("One", None)])).await;

    assert!(refused.is_err());
    assert_eq!(task::Entity::find().all(&world.database.conn).await.unwrap().len(), 1);
}

#[tokio::test]
async fn deleting_a_set_forgets_that_a_step_named_it() {
    let world = rust_world().await;
    propose(&world, step("Wire", Some(&named(&["Rust/Axum"])))).await.unwrap();
    let axum = repo::principle_set::list_oldest_first(&world.database.conn).await.unwrap().into_iter().find(|set| set.name == "Axum").unwrap();

    principle_set::Entity::delete_by_id(axum.id).exec(&world.database.conn).await.unwrap();

    assert_eq!(task_principle_set::Entity::find().all(&world.database.conn).await.unwrap().len(), 0);
}
