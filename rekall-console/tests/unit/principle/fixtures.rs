//! A database with the projects Vega and Orion, the set Rust application, and the services over it.

use rekall_core::principle::ProjectPrincipleService;
use rekall_core::{system_clock, Clock, Ctx, EventBus, PublishedEvent};
use rekall_kernel::{Id, Instant};
use rekall_store::{company, project, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};
use tokio::sync::broadcast::Receiver;

use crate::principle::{
    PrincipleAdoptionService, PrincipleChoiceCommand, PrincipleCommand, PrincipleExportService, PrincipleImportService, PrincipleRecordView, PrincipleService, PrincipleSetCommand,
    PrincipleSetService, PrincipleSetView, PrincipleTopicRecordView, PrincipleTopicService,
};

pub(crate) struct Fixture {
    _database: rekall_store::Database,
    bus: EventBus,
    pub sets: PrincipleSetService,
    pub principles: PrincipleService,
    pub adoption: PrincipleAdoptionService,
    pub topics: PrincipleTopicService,
    pub exporting: PrincipleExportService,
    pub importing: PrincipleImportService,
    pub vega: Id,
    pub orion: Id,
    other: Id,
}

impl Fixture {
    pub async fn new() -> Self {
        Self::on_clock(system_clock()).await
    }

    pub async fn on_clock(clock: Clock) -> Self {
        let database = rekall_store::open_temporary().await.unwrap();
        let bus = EventBus::new();
        let mut ctx = Ctx::new(database.conn.clone(), bus.clone());
        ctx.clock = clock;
        let company = a_company(&database.conn).await;
        let vega = a_project(&database.conn, company, "Vega", "VG").await;
        let orion = a_project(&database.conn, company, "Orion", "OR").await;
        let topics = PrincipleTopicService::new(ctx.clone()).list().await.unwrap();
        let other = topics.iter().find(|topic| topic.name == "Other").unwrap().id;
        Self {
            other,
            sets: PrincipleSetService::new(ctx.clone()),
            principles: PrincipleService::new(ctx.clone()),
            topics: PrincipleTopicService::new(ctx.clone()),
            exporting: PrincipleExportService::new(ctx.clone()),
            adoption: PrincipleAdoptionService::new(ctx.clone(), ProjectPrincipleService::new(ctx.clone())),
            importing: PrincipleImportService::new(ctx.clone(), ProjectPrincipleService::new(ctx)),
            vega,
            orion,
            bus,
            _database: database,
        }
    }

    pub fn draft(&self, title: &str, body: &str) -> PrincipleCommand {
        PrincipleCommand { topic_id: Some(self.other), ..command(title, body) }
    }

    pub async fn languages(&self) -> Vec<PrincipleSetView> {
        self.sets.list().await.unwrap().into_iter().filter(|set| !set.general).collect()
    }

    pub async fn general(&self) -> PrincipleSetView {
        self.sets.list().await.unwrap().into_iter().find(|set| set.general).unwrap()
    }

    pub async fn set(&self, name: &str) -> PrincipleSetView {
        self.sets.create(set_command(name)).await.unwrap()
    }

    pub async fn framework(&self, language_id: Id, name: &str) -> PrincipleSetView {
        let command = PrincipleSetCommand { parent_id: Some(language_id), ..set_command(name) };
        self.sets.create(command).await.unwrap()
    }

    pub async fn leave_out(&self, project_id: Id, set_ids: &[Id], left_out_ids: &[Id]) {
        let choice = PrincipleChoiceCommand { set_ids: set_ids.to_vec(), left_out_ids: left_out_ids.to_vec(), ..Default::default() };
        self.adoption.replace(project_id, choice).await.unwrap();
    }

    pub async fn topic(&self, name: &str) -> PrincipleTopicRecordView {
        self.topics.list().await.unwrap().into_iter().find(|topic| topic.name == name).unwrap()
    }

    pub async fn shared(&self, set_id: Id, title: &str) -> PrincipleRecordView {
        self.principles.create_in_set(set_id, self.draft(title, &format!("{title}."))).await.unwrap()
    }

    pub async fn own(&self, project_id: Id, title: &str) -> PrincipleRecordView {
        self.principles.create_in_project(project_id, self.draft(title, &format!("{title}."))).await.unwrap()
    }

    pub async fn choose(&self, project_id: Id, set_ids: &[Id], principle_ids: &[Id]) {
        let choice = PrincipleChoiceCommand { set_ids: set_ids.to_vec(), principle_ids: principle_ids.to_vec(), ..Default::default() };
        self.adoption.replace(project_id, choice).await.unwrap();
    }

    pub fn listen(&self) -> Receiver<PublishedEvent> {
        self.bus.subscribe()
    }
}

pub(crate) fn set_command(name: &str) -> PrincipleSetCommand {
    PrincipleSetCommand { name: Some(name.into()), ..Default::default() }
}

pub(crate) fn command(title: &str, body: &str) -> PrincipleCommand {
    PrincipleCommand { title: Some(title.into()), body_markdown: Some(body.into()), ..Default::default() }
}

/// The `projectId` of every principle event published since `listen`.
pub(crate) fn announced(events: &mut Receiver<PublishedEvent>) -> Vec<Option<Id>> {
    std::iter::from_fn(|| events.try_recv().ok())
        .filter(|event| event.name() == "principle")
        .map(|event| event.payload()["projectId"].as_str().map(|id| id.parse().unwrap()))
        .collect()
}

async fn a_company(db: &sea_orm::DatabaseConnection) -> Id {
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    company.id
}

async fn a_project(db: &sea_orm::DatabaseConnection, company_id: Id, title: &str, task_key: &str) -> Id {
    let now = Instant::now();
    let project = project::Model {
        id: Id::random(), label: title.to_lowercase(), title: title.into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: false,
        review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: task_key.into(), company_id, created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    project.id
}
