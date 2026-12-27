use rekall_kernel::{Id, Instant};
use rekall_store::repository as repo;
use rekall_store::{company, project, project_principle_set, task, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use crate::flow::{FlowProposalService, StepLinkService, StepPlacementService};
use crate::principle::{PrincipleAuthoringService, PrincipleDraft, PrincipleHome};
use crate::step::{NewStep, TaskStepService};
use crate::task::TaskAuthoringService;
use crate::timeentry::TimeEntryService;
use crate::{Ctx, EventBus};

pub struct World {
    pub database: rekall_store::Database,
    pub ctx: Ctx,
    pub steps: TaskStepService,
    pub flows: FlowProposalService,
    pub tasks: TaskAuthoringService,
    pub task_id: Id,
}

pub async fn world_following(homes: &[(&str, Option<&str>)]) -> World {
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
    let tasks = TaskAuthoringService::new(ctx.clone(), steps.clone(), flows.clone());
    World { database, ctx, steps, flows, tasks, task_id }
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

pub async fn rust_world() -> World {
    world_following(&[("Rust", None), ("Rust", Some("Axum"))]).await
}

pub fn named(names: &[&str]) -> Vec<String> {
    names.iter().map(|name| name.to_string()).collect()
}

pub fn step<'a>(title: &'a str, principles: Option<&'a [String]>) -> NewStep<'a> {
    NewStep { principles, ..NewStep::titled(title, None) }
}
