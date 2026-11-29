use rekall_kernel::Instant;
use rekall_store::{company, project, task, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::EventBus;

/// The `knowledge` field of the context of `VG-12`, on a project that proposes or not.
async fn knowledge_field(knowledge_proposals: bool) -> Option<String> {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals, review_session_writes: false,
        task_key: "VG".into(), company_id: company.id, created_at: now, updated_at: now,
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    let mut monitor = task::Model::new("monitor".into(), "Monitor payments".into(), vega.id, now);
    monitor.code = "VG-12".into();
    monitor.clone().into_active_model().insert(db).await.unwrap();
    let service = ContextService::new(Ctx::new(database.conn.clone(), EventBus::new()));

    let record = service.load(Some(AnchorEntity::Task), "VG-12").await.unwrap();

    record.references[0].fields.iter().find(|(name, _)| name == "knowledge").map(|(_, value)| value.clone())
}

#[tokio::test]
async fn a_project_that_proposes_knowledge_tells_the_session_to_before_its_last_wrapup() {
    let told = knowledge_field(true).await.expect("the project carries the field");

    assert!(told.starts_with("propose."), "{told}");
    assert!(told.contains("Before the wrapup that ends this session"), "{told}");
}

#[tokio::test]
async fn a_project_with_proposals_switched_off_carries_no_knowledge_field() {
    assert_eq!(knowledge_field(false).await, None);
}
