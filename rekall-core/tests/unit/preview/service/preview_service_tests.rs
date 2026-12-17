use std::sync::Arc;

use rekall_kernel::{Id, Instant, RekallError};
use rekall_store::{company, project, task, ProjectStatus};
use sea_orm::{ActiveModelTrait, ActiveValue::Set, IntoActiveModel};

use super::*;
use crate::preview::InMemoryPreviewHost;
use crate::EventBus;

async fn setup() -> (rekall_store::Database, PreviewService, task::Model) {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let project = project::Model {
        id: Id::random(),
        label: "vega".into(),
        task_key: "VG".into(),
        title: "Vega".into(),
        status: ProjectStatus::Active,
        icon: "folder".into(),
        description: None,
        blueprint_markdown: None,
        repo_folder: None,
        auto_commit: false,
        main_branch: None,
        pull_request_flow: false,
        knowledge_proposals: true,
        review_session_writes: false,
        auto_approve_steps: false,
        live_preview: true,
        company_id: company.id,
        created_at: now,
        updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    let mut task = task::Model::new("preview-ui".into(), "Preview UI".into(), project.id, now);
    task.code = "VG-42".into();
    task.clone().into_active_model().insert(db).await.unwrap();

    let events = EventBus::new();
    let host = Arc::new(InMemoryPreviewHost::default());
    let service = PreviewService::new(Ctx::new(database.conn.clone(), events), host);
    (database, service, task)
}

#[tokio::test]
async fn prepares_and_publishes_an_opted_in_task() {
    let (_db, service, task) = setup().await;
    let prepared = service.prepare_for_task(None, "VG-42").await.unwrap();
    assert!(prepared.draft.ends_with(format!("tasks/{}/draft", task.id)));
    assert!(prepared.shared.ends_with(format!("{}/shared", task.project_id)));
    assert!(service.list().is_empty());

    let first = service.publish_for_task(Some("vega"), "VG-42").await.unwrap();
    let second = service.publish_for_task(None, "VG-42").await.unwrap();
    assert_eq!(first.task_id, task.id);
    assert_eq!(second.browser_url, first.browser_url);
    assert_ne!(second.revision, first.revision);
    assert_eq!(service.get(task.id).await.unwrap(), Some(second.clone()));
    assert_eq!(service.stop(task.id).await.unwrap(), Some(second));
    assert!(service.list().is_empty());
}

#[tokio::test]
async fn refuses_a_project_without_opt_in() {
    let (db, service, task) = setup().await;
    project::ActiveModel { id: Set(task.project_id), live_preview: Set(false), ..Default::default() }
        .update(&db.conn).await.unwrap();

    assert!(matches!(service.prepare_for_task(None, &task.code).await, Err(RekallError::Conflict(_))));
    assert!(matches!(service.publish_for_task(None, &task.code).await, Err(RekallError::Conflict(_))));
    assert!(service.list().is_empty());
}

#[tokio::test]
async fn refuses_epics_and_unknown_tasks() {
    let (db, service, task) = setup().await;
    task::ActiveModel { id: Set(task.id), kind: Set(rekall_store::TaskKind::Epic), ..Default::default() }
        .update(&db.conn).await.unwrap();

    assert!(matches!(service.prepare_for_task(None, &task.code).await, Err(RekallError::IllegalArgument(_))));
    assert!(matches!(service.publish_for_task(None, "VG-404").await, Err(RekallError::UnknownAnchor(_))));
}
