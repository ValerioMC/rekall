use std::sync::Arc;

use rekall_kernel::{Id, Instant, RekallError};
use rekall_store::{company, project, task, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::preview::{InMemoryPreviewHost, PreviewComment, PreviewElementContext};
use crate::EventBus;

async fn setup() -> (rekall_store::Database, PreviewService, Arc<InMemoryPreviewHost>, EventBus, task::Model) {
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
    let host = Arc::new(InMemoryPreviewHost::new());
    let service = PreviewService::new(Ctx::new(database.conn.clone(), events.clone()), host.clone());
    (database, service, host, events, task)
}

#[tokio::test]
async fn starts_comments_and_stops_a_preview_announcing_every_transition() {
    let (_db, service, host, events, task) = setup().await;
    let mut rx = events.subscribe();

    let started = service.start(task.id, "http://localhost:5173/").await.unwrap();
    assert_eq!(started.task_id, task.id);
    assert_eq!(started.task_code, "VG-42");
    assert_eq!(started.target_url, "http://localhost:5173");
    assert_eq!(service.get(task.id), Some(started.clone()));
    assert_eq!(service.list().len(), 1);
    let event = rx.try_recv().unwrap();
    assert_eq!(event.name(), "preview-session");
    assert_eq!(event.payload()["action"], "started");

    let comment = PreviewComment {
        comment: "Tighten header spacing".into(),
        element: PreviewElementContext {
            selector: "header".into(),
            tag: "header".into(),
            text: Some("Vega".into()),
            page_url: "/".into(),
            component_hint: None,
            outer_html_snippet: None,
            rect: None,
        },
    };
    let outcome = service.submit_comment(task.id, comment).unwrap();
    assert_eq!(outcome.comments_sent, 1);
    assert_eq!(host.recorded_comments().len(), 1);
    let updated = rx.try_recv().unwrap();
    assert_eq!(updated.payload()["action"], "updated");
    assert_eq!(updated.payload()["preview"]["commentsSent"], 1);

    let stopped = service.stop(task.id).await.unwrap();
    assert!(stopped.is_some());
    assert!(service.get(task.id).is_none());
    let stop_event = rx.try_recv().unwrap();
    assert_eq!(stop_event.payload()["action"], "stopped");
    assert!(stop_event.payload()["preview"].is_null());
}

#[tokio::test]
async fn refuses_non_loopback_target_url_without_touching_host() {
    let (_db, service, _host, _events, task) = setup().await;

    let err = service.start(task.id, "https://example.com").await.unwrap_err();
    assert!(matches!(err, RekallError::IllegalArgument(_)));
    assert!(service.list().is_empty());
}

#[tokio::test]
async fn starts_and_stops_by_task_code_anchor() {
    let (_db, service, _host, _events, task) = setup().await;

    let started = service.start_for_task(None, "VG-42", "http://localhost:5173").await.unwrap();
    assert_eq!(started.task_id, task.id);

    let stopped = service.stop_for_task(None, "VG-42").await.unwrap();
    assert!(stopped.is_some());
}
