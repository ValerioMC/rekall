use rekall_kernel::Instant;
use rekall_store::{company, project, task, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::EventBus;

/// The field `name` of the context of `VG-12`, on a project with the given flags.
async fn project_field(name: &str, knowledge_proposals: bool, auto_approve_steps: bool, live_preview: bool) -> Option<String> {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals, review_session_writes: false, auto_approve_steps, live_preview,
        task_key: "VG".into(), company_id: company.id, created_at: now, updated_at: now,
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    let mut monitor = task::Model::new("monitor".into(), "Monitor payments".into(), vega.id, now);
    monitor.code = "VG-12".into();
    monitor.clone().into_active_model().insert(db).await.unwrap();
    let service = ContextService::new(Ctx::new(database.conn.clone(), EventBus::new()));

    let record = service.load(Some(AnchorEntity::Task), "VG-12").await.unwrap();

    record.references[0].fields.iter().find(|(field, _)| field == name).map(|(_, value)| value.clone())
}

#[tokio::test]
async fn a_project_that_proposes_knowledge_tells_the_session_to_before_its_last_wrapup() {
    let told = project_field("knowledge", true, false, false).await.expect("the project carries the field");

    assert!(told.starts_with("propose."), "{told}");
    assert!(told.contains("Before the wrapup that ends this session"), "{told}");
    assert!(told.contains("principles, behaviour and high-level design"), "{told}");
    assert!(told.contains("never source file names"), "{told}");
}

#[tokio::test]
async fn a_project_with_proposals_switched_off_carries_no_knowledge_field() {
    assert_eq!(project_field("knowledge", false, false, false).await, None);
}

#[tokio::test]
async fn a_project_that_approves_claims_tells_the_session_nobody_reviews_its_steps_or_tasks() {
    let told = project_field("auto-approve", true, true, false).await.expect("the project carries the field");

    assert!(told.starts_with("on."), "{told}");
    assert!(told.contains("a task with no steps"), "{told}");
    assert!(told.contains("approved at once"), "{told}");
}

#[tokio::test]
async fn a_project_that_leaves_claims_for_review_carries_no_auto_approve_field() {
    assert_eq!(project_field("auto-approve", true, false, false).await, None);
}

#[tokio::test]
async fn a_project_with_live_preview_explains_the_static_mockup_workflow() {
    let told = project_field("live-preview", true, false, true).await.expect("the project carries the field");

    assert!(told.starts_with("on."), "{told}");
    assert!(told.contains("rekall_preview"), "{told}");
    for instruction in [
        "starts with a mockup",
        "mockup step before the first step that changes a screen",
        "<mockup>",
        "prepare",
        "index.html",
        "HTML and CSS only",
        "example data",
        "radio buttons",
        "<details>",
        ":target",
        "shared folder",
        "publish",
        "Open mockup",
        "write no application code",
        "claim nothing",
        "state=\"approved\"",
        "never approve for the user",
        "never call the approval address",
    ] {
        assert!(told.contains(instruction), "{told}");
    }
}

#[tokio::test]
async fn a_project_without_live_preview_carries_no_live_preview_field() {
    assert_eq!(project_field("live-preview", true, false, false).await, None);
}

#[tokio::test]
async fn task_context_renders_waiting_and_approved_mockup_blocks() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: true,
        task_key: "VG".into(), company_id: company.id, created_at: now, updated_at: now,
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    let mut task = task::Model::new("monitor".into(), "Monitor payments".into(), vega.id, now);
    task.code = "VG-12".into();
    task.clone().into_active_model().insert(db).await.unwrap();

    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let reviews = MockupReviewService::new(ctx.clone());
    let service = ContextService::new(ctx);
    let rev = Id::random();

    reviews.mark_waiting(task.id, rev).await.unwrap();
    let waiting_record = service.load(Some(AnchorEntity::Task), "VG-12").await.unwrap();
    let waiting_md = ContextRenderer.render(&DeveloperProfileView::default(), &[waiting_record]);
    assert!(waiting_md.contains(&format!("<mockup state=\"waiting\" revision=\"{rev}\">")), "{waiting_md}");
    assert!(waiting_md.contains("Publish or republish"), "{waiting_md}");
    assert!(waiting_md.contains("do not claim"), "{waiting_md}");

    reviews.mark_approved(task.id, rev, "/tmp/rekall/approved".into()).await.unwrap();
    let approved_record = service.load(Some(AnchorEntity::Task), "VG-12").await.unwrap();
    let approved_md = ContextRenderer.render(&DeveloperProfileView::default(), &[approved_record]);
    assert!(approved_md.contains(&format!("<mockup state=\"approved\" revision=\"{rev}\" approved-path=\"/tmp/rekall/approved\">")), "{approved_md}");
    assert!(approved_md.contains("/tmp/rekall/approved"), "{approved_md}");
}
