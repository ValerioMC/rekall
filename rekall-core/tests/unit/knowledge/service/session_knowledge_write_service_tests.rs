use rekall_kernel::Instant;
use rekall_store::{
    company, knowledge_version, project_component, project_section, section_context, task, KnowledgeChangeState, KnowledgeSubject,
    ProjectStatus,
};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use super::*;
use crate::EventBus;

const PAGE_TOOL: &str = "Written by a session with rekall_project_section.";

struct World {
    writes: SessionKnowledgeWriteService,
    database: rekall_store::Database,
    vega: project::Model,
    setup_id: Id,
    api_id: Id,
}

/// Project `vega` with the page *Setup* in *General*, the component `api` and the task `VG-12`.
async fn world(review_session_writes: bool) -> World {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(),
        description: None, blueprint_markdown: None, repo_folder: Some("/work/vega".into()), auto_commit: false, main_branch: None,
        pull_request_flow: false, knowledge_proposals: true, review_session_writes, auto_approve_steps: false, live_preview: false, task_key: "VG".into(), company_id: company.id,
        created_at: now, updated_at: now,
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    let mut monitor = task::Model::new("monitor".into(), "Monitor".into(), vega.id, now);
    monitor.code = "VG-12".into();
    monitor.into_active_model().insert(db).await.unwrap();
    let general = section_context::Model { id: Id::random(), project_id: vega.id, title: "General".into(), position: 0, created_at: now, updated_at: now };
    general.clone().into_active_model().insert(db).await.unwrap();
    let setup = project_section::Model {
        id: Id::random(), project_id: vega.id, context_id: general.id, title: "Setup".into(), body_markdown: "Install staging.".into(),
        position: 0, created_at: now, updated_at: now,
    };
    setup.clone().into_active_model().insert(db).await.unwrap();
    let api = project_component::Model {
        id: Id::random(), project_id: vega.id, name: "api".into(), folder: "/work/vega/api".into(), summary: "Takes payments.".into(),
        description: "About the api.".into(), position: 0, created_at: now, updated_at: now,
    };
    api.clone().into_active_model().insert(db).await.unwrap();
    let writes = SessionKnowledgeWriteService::new(Ctx::new(database.conn.clone(), EventBus::new()));
    World { writes, database, vega, setup_id: setup.id, api_id: api.id }
}

async fn a_page(world: &World, title: &str, body: &str, context: Option<&str>, on_clash: OnTitleClash) -> Result<SessionWrite<SectionWritten>> {
    let draft = SectionDraft { title: Some(title), body: Some(body), context };
    world.writes.write_page(None, Some("VG-12"), draft, on_clash).await
}

async fn a_component(world: &World, name: &str, folder: &str, summary: &str, replace: bool) -> Result<SessionWrite<ComponentWritten>> {
    let draft = ComponentDraft { name: Some(name), folder: Some(folder), summary: Some(summary), description: Some("About it.") };
    world.writes.write_component(&ProjectRef::bare("vega"), Some("VG-12"), draft, replace).await
}

fn waited<T: std::fmt::Debug>(outcome: Result<SessionWrite<T>>) -> WaitingWrite {
    match outcome.unwrap() {
        SessionWrite::Waiting(waiting) => *waiting,
        SessionWrite::Written(written) => panic!("written at once: {written:?}"),
    }
}

async fn pages(world: &World) -> Vec<(String, String)> {
    let rows = repo::project_section::list_of_project(&world.database.conn, world.vega.id).await.unwrap();
    rows.into_iter().map(|page| (page.title, page.body_markdown)).collect()
}

async fn components(world: &World) -> Vec<(String, String)> {
    let rows = repo::project_component::list_of_project(&world.database.conn, world.vega.id).await.unwrap();
    rows.into_iter().map(|component| (component.name, component.summary)).collect()
}

async fn waiting(world: &World) -> Vec<knowledge_change::Model> {
    repo::knowledge_change::list_pending_of_project(&world.database.conn, world.vega.id).await.unwrap()
}

async fn versions(world: &World) -> Vec<knowledge_version::Model> {
    knowledge_version::Entity::find().all(&world.database.conn).await.unwrap()
}

fn setup(body: &str) -> Vec<(String, String)> {
    vec![("Setup".into(), body.into())]
}

fn api(summary: &str) -> Vec<(String, String)> {
    vec![("api".into(), summary.into())]
}

#[tokio::test]
async fn without_review_a_rewritten_page_lands_and_its_replaced_text_is_kept() {
    let world = world(false).await;

    let written = a_page(&world, "setup", "Run it locally.", None, OnTitleClash::Replace).await.unwrap();

    assert!(matches!(written, SessionWrite::Written(written) if written.replaced));
    assert_eq!(pages(&world).await, setup("Run it locally."));
    assert!(waiting(&world).await.is_empty());
    let kept = versions(&world).await.remove(0);
    assert_eq!((kept.subject, kept.record_id, kept.change_id), (KnowledgeSubject::Page, world.setup_id, None));
    assert_eq!(kept.reason, "Replaced by a session with rekall_project_section");
    assert_eq!(kept.source_task_codes.0, ["VG-12"]);
    assert!(matches!(kept.snapshot, VersionSnapshot::Page(page) if page.body == "Install staging."));
}

#[tokio::test]
async fn without_review_a_new_record_or_an_unchanged_one_keeps_no_version() {
    let world = world(false).await;

    a_page(&world, "Monitoring", "Watched.", None, OnTitleClash::Refuse).await.unwrap();
    a_page(&world, "Setup", "Install staging.", None, OnTitleClash::Replace).await.unwrap();
    a_component(&world, "relay", "relay", "Forwards alerts.", false).await.unwrap();

    assert!(versions(&world).await.is_empty());
}

#[tokio::test]
async fn without_review_a_component_found_by_its_folder_is_rewritten_and_its_replaced_text_is_kept() {
    let world = world(false).await;

    let written = a_component(&world, "payments", "api", "Charges cards.", false).await.unwrap();

    assert!(matches!(written, SessionWrite::Written(written) if written.name == "api" && written.replaced));
    assert_eq!(components(&world).await, api("Charges cards."));
    let kept = versions(&world).await.remove(0);
    assert_eq!((kept.subject, kept.record_id), (KnowledgeSubject::Component, world.api_id));
    assert_eq!(kept.reason, "Replaced by a session with rekall_component");
    assert_eq!(kept.source_task_codes.0, ["VG-12"]);
}

#[tokio::test]
async fn under_review_a_page_rewrite_waits_with_its_reason_and_source_and_the_page_stays() {
    let world = world(true).await;

    let waiting_write = waited(a_page(&world, "setup", "Run it locally.", Some("Elsewhere"), OnTitleClash::Replace).await);

    let change = waiting_write.recorded.change;
    assert_eq!((change.action, change.title.as_str()), (KnowledgeAction::Rewrite, "Setup"));
    assert_eq!((change.reason.as_str(), change.source_task_codes.as_slice()), (PAGE_TOOL, ["VG-12".to_string()].as_slice()));
    assert!(matches!(change.after, Some(KnowledgeSnapshot::Page(page)) if page.area == "General" && page.body == "Run it locally."));
    assert_eq!(waiting_write.project_anchor, "project:vega");
    assert_eq!(pages(&world).await, setup("Install staging."));
    assert!(versions(&world).await.is_empty());
}

#[tokio::test]
async fn under_review_a_new_page_waits_as_an_add_and_a_replacement_keeps_its_title_and_area() {
    let world = world(true).await;
    let draft = SectionDraft { title: Some("Monitoring"), body: Some("Watched."), context: Some("Operations") };
    waited(world.writes.write_page(Some(&ProjectRef::bare("vega")), None, draft, OnTitleClash::Refuse).await);

    let refused = a_page(&world, "monitoring", "Watched in Grafana.", None, OnTitleClash::Refuse).await.unwrap_err();
    let replaced = waited(a_page(&world, "monitoring", "Watched in Grafana.", Some("Other"), OnTitleClash::Replace).await);

    assert!(refused.message().contains("A change is already waiting on the page 'Monitoring'"), "{}", refused.message());
    assert!(replaced.recorded.replaced);
    assert!(matches!(replaced.recorded.change.after,
        Some(KnowledgeSnapshot::Page(page)) if page.title == "Monitoring" && page.area == "Operations" && page.body == "Watched in Grafana."));
    assert_eq!(waiting(&world).await.len(), 1);
    assert_eq!(pages(&world).await, setup("Install staging."));
}

#[tokio::test]
async fn under_review_a_taken_page_title_is_refused_without_replace() {
    let world = world(true).await;

    let refused = a_page(&world, "Setup", "Run it locally.", None, OnTitleClash::Refuse).await.unwrap_err();

    assert!(refused.message().contains("already has a section titled 'Setup'"), "{}", refused.message());
    assert!(waiting(&world).await.is_empty());
}

#[tokio::test]
async fn under_review_a_component_found_by_its_folder_waits_as_a_rewrite_under_its_own_name() {
    let world = world(true).await;

    let waiting_write = waited(a_component(&world, "payments", "api", "Charges cards.", false).await);

    let change = waiting_write.recorded.change;
    assert_eq!((change.action, change.title.as_str()), (KnowledgeAction::Rewrite, "api"));
    assert_eq!(change.reason, "Written by a session with rekall_component.");
    assert_eq!(change.source_task_codes, ["VG-12"]);
    assert_eq!(components(&world).await, api("Takes payments."));
}

#[tokio::test]
async fn under_review_a_new_component_waits_as_one_add_whatever_name_or_folder_it_is_found_by() {
    let world = world(true).await;
    let first = waited(a_component(&world, "relay", "services/relay", "Forwards alerts.", false).await);

    let refused = a_component(&world, "alert-relay", "services/relay", "Forwards alerts to a phone.", false).await.unwrap_err();
    let replaced = waited(a_component(&world, "alert-relay", "services/relay", "Forwards alerts to a phone.", true).await);

    assert_eq!(first.recorded.change.action, KnowledgeAction::Add);
    assert!(refused.message().contains("A change is already waiting on the component 'relay'"), "{}", refused.message());
    assert!(matches!(replaced.recorded.change.after, Some(KnowledgeSnapshot::Component(component))
        if component.name == "relay" && component.folder == "/work/vega/services/relay" && component.summary == "Forwards alerts to a phone."));
    let changes = waiting(&world).await;
    assert_eq!((changes.len(), changes[0].state), (1, KnowledgeChangeState::Pending));
    assert_eq!(components(&world).await, api("Takes payments."));
}

#[tokio::test]
async fn a_task_of_another_project_is_not_a_source_of_a_component() {
    let world = world(true).await;
    let draft = ComponentDraft { name: Some("relay"), folder: Some("relay"), summary: Some("Forwards."), description: Some("About it.") };

    let waiting_write = waited(world.writes.write_component(&ProjectRef::bare("vega"), Some("OR-1"), draft, false).await);

    assert!(waiting_write.recorded.change.source_task_codes.is_empty());
}
