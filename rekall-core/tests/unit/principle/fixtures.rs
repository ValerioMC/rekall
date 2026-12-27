//! A database with the project Vega and a clock that moves a second at every reading, so records
//! written one after the other are ordered.

use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::Arc;

use rekall_kernel::{Id, Instant};
use rekall_store::{company, principle_set, project, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};
use tokio::sync::broadcast::Receiver;

use crate::principle::{
    PrincipleAuthoringService, PrincipleDraft, PrincipleHome, PrincipleLibraryService, PrincipleStreamEvent, PrincipleWritten,
    ProjectPrincipleService, SharedPrincipleSetView,
};
use crate::{Ctx, EventBus, ProjectRef, PublishedEvent};

pub(crate) struct World {
    database: rekall_store::Database,
    bus: EventBus,
    pub authoring: PrincipleAuthoringService,
    pub library: PrincipleLibraryService,
    pub vega: Id,
}

impl World {
    pub async fn new() -> Self {
        let database = rekall_store::open_temporary().await.unwrap();
        let bus = EventBus::new();
        let mut ctx = Ctx::new(database.conn.clone(), bus.clone());
        ctx.clock = advancing_clock();
        let vega = a_project(&database.conn).await;
        Self {
            authoring: PrincipleAuthoringService::new(ctx.clone()),
            library: PrincipleLibraryService::new(ctx.clone(), ProjectPrincipleService::new(ctx)),
            vega,
            bus,
            database,
        }
    }

    pub async fn write(&self, draft: PrincipleDraft) -> PrincipleWritten {
        self.authoring.write(draft).await.unwrap()
    }

    pub async fn languages(&self) -> Vec<SharedPrincipleSetView> {
        self.library.sets().await.unwrap().into_iter().filter(|set| set.name != principle_set::GENERAL_NAME).collect()
    }

    pub fn db(&self) -> &sea_orm::DatabaseConnection {
        &self.database.conn
    }

    pub fn events(&self) -> Receiver<PublishedEvent> {
        self.bus.subscribe()
    }
}

pub(crate) fn shared(language: &str, title: &str, body: &str) -> PrincipleDraft {
    draft(shelf(language, None, "How services are written."), title, body)
}

pub(crate) fn in_framework(language: &str, framework: &str, title: &str, body: &str) -> PrincipleDraft {
    draft(shelf(language, Some(framework), "How windows are written."), title, body)
}

pub(crate) fn own(project: &str, title: &str, body: &str) -> PrincipleDraft {
    draft(PrincipleHome::Project(ProjectRef::bare(project)), title, body)
}

fn shelf(language: &str, framework: Option<&str>, description: &str) -> PrincipleHome {
    PrincipleHome::Set { language: language.into(), framework: framework.map(str::to_string), description: Some(description.into()) }
}

fn draft(home: PrincipleHome, title: &str, body: &str) -> PrincipleDraft {
    PrincipleDraft { home, topic: "Errors".into(), title: title.into(), body_markdown: body.into(), replace: false }
}

/// The projects each announced change named, in order.
pub(crate) fn announced(feed: &mut Receiver<PublishedEvent>) -> Vec<Option<Id>> {
    std::iter::from_fn(|| feed.try_recv().ok())
        .filter_map(|event| event.downcast::<PrincipleStreamEvent>().map(|change| change.project_id))
        .collect()
}

fn advancing_clock() -> crate::Clock {
    let reading = AtomicI64::new(0);
    Arc::new(move || Instant::EPOCH.plus_seconds(reading.fetch_add(1, Ordering::Relaxed)))
}

async fn a_project(db: &sea_orm::DatabaseConnection) -> Id {
    let now = Instant::EPOCH;
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: false, review_session_writes: false, auto_approve_steps: false, live_preview: false,
        task_key: "VG".into(), company_id: company.id, created_at: now, updated_at: now,
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    vega.id
}
