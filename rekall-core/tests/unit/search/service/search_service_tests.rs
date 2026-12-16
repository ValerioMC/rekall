use rekall_kernel::Instant;
use rekall_store::{company, project, project_section, section_context, section_coordinate, ProjectStatus};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::EventBus;

#[test]
fn an_excerpt_surrounds_the_match_on_one_line_cut_at_a_word() {
    let text = format!("{}the\nsettlement   batch runs nightly {}", "word ".repeat(30), "tail ".repeat(30));
    let excerpt = excerpt(Some(&text), "Settlement batch");
    assert!(excerpt.starts_with("…word"), "{excerpt}");
    assert!(excerpt.ends_with('…'));
    assert!(excerpt.contains("the settlement batch runs nightly"));
    assert!(!excerpt.contains('\n'));
    assert!(!excerpt.contains("  "));
    assert!(jstr::len(&excerpt) <= 2 * EXCERPT_RADIUS + "settlement batch".len() + 2);
}

#[test]
fn a_short_text_is_returned_whole_with_no_ellipsis() {
    assert_eq!(excerpt(Some("Wire the export"), "export"), "Wire the export");
}

const DASHBOARD: &str = "https://grafana.vega.example/d/payments";

struct World {
    search: SearchService,
    database: rekall_store::Database,
    vega: project::Model,
    orion: project::Model,
}

async fn world() -> World {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = a_project(db, company.id, "vega", "VG").await;
    let orion = a_project(db, company.id, "orion", "OR").await;
    let search = SearchService::new(Ctx::new(database.conn.clone(), EventBus::new()));
    World { search, database, vega, orion }
}

async fn a_project(db: &sea_orm::DatabaseConnection, company_id: Id, label: &str, key: &str) -> project::Model {
    let now = Instant::now();
    let project = project::Model {
        id: Id::random(), label: label.into(), title: label.into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false,
        knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: key.into(), company_id, created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    project
}

async fn a_page(world: &World, project: &project::Model, title: &str, body: &str) -> project_section::Model {
    let db = &world.database.conn;
    let now = Instant::now();
    let area = section_context::Model { id: Id::random(), project_id: project.id, title: format!("Area of {title}"), position: 0, created_at: now, updated_at: now };
    area.clone().into_active_model().insert(db).await.unwrap();
    let page = project_section::Model {
        id: Id::random(), project_id: project.id, context_id: area.id, title: title.into(), body_markdown: body.into(), position: 0,
        created_at: now, updated_at: now,
    };
    page.clone().into_active_model().insert(db).await.unwrap();
    page
}

async fn an_entry(world: &World, page: &project_section::Model, name: &str, address: &str, environment: &str, note: &str) -> Id {
    let now = Instant::now();
    let entry = section_coordinate::Model {
        id: Id::random(), project_id: page.project_id, section_id: page.id, name: name.into(), address: address.into(),
        environment: environment.into(), note: note.into(), project_connection_id: None, source_task_id: None, position: 0,
        created_at: now, updated_at: now,
    };
    let id = entry.id;
    entry.into_active_model().insert(&world.database.conn).await.unwrap();
    id
}

async fn found(world: &World, term: &str) -> Vec<SearchHit> {
    world.search.search(Some(term)).await.unwrap()
}

#[tokio::test]
async fn a_page_is_found_by_its_title_or_body_and_names_its_project_and_no_task() {
    let world = world().await;
    let monitoring = a_page(&world, &world.vega, "Monitoring", "Dashboards live in Grafana.").await;

    for term in ["monitor", "grafana"] {
        let hit = found(&world, term).await.remove(0);
        assert_eq!((hit.kind, hit.title.as_str(), hit.r#where.as_str()), (SearchHitKind::Page, "Monitoring", "project:vega"), "{term}");
        assert_eq!((hit.project_id, hit.page_id, hit.entry_id, hit.task_id), (world.vega.id, Some(monitoring.id), None, None));
        assert_eq!((hit.page_title.as_deref(), hit.excerpt.as_str()), (Some("Monitoring"), "Dashboards live in Grafana."));
    }
}

#[tokio::test]
async fn an_entry_is_found_by_name_address_note_or_environment_and_shows_the_words_around_the_match() {
    let world = world().await;
    let page = a_page(&world, &world.vega, "Operations", "How it is watched.").await;
    let entry = an_entry(&world, &page, "Payments dashboard", DASHBOARD, "production", "Error rate and latency").await;

    for (term, shown) in [
        ("payments dash", DASHBOARD),
        ("grafana", DASHBOARD),
        ("latency", "Error rate and latency"),
        ("produc", "production"),
    ] {
        let hit = found(&world, term).await.remove(0);
        assert_eq!((hit.kind, hit.title.as_str(), hit.excerpt.as_str()), (SearchHitKind::Entry, "Payments dashboard", shown), "{term}");
        assert_eq!((hit.page_id, hit.entry_id, hit.task_id), (Some(page.id), Some(entry), None));
        assert_eq!(hit.page_title.as_deref(), Some("Operations"));
    }
}

#[tokio::test]
async fn a_project_scope_narrows_pages_and_entries() {
    let world = world().await;
    let vega = a_page(&world, &world.vega, "Monitoring", "Grafana.").await;
    let orion = a_page(&world, &world.orion, "Alerts", "Grafana too.").await;
    an_entry(&world, &orion, "Board", DASHBOARD, "", "").await;

    let hits = world.search.search_in_project(Some("grafana"), &ProjectRef::bare("vega")).await.unwrap();

    assert_eq!(hits.iter().map(|hit| hit.page_id).collect::<Vec<_>>(), [Some(vega.id)]);
}

#[tokio::test]
async fn each_kind_keeps_at_most_eight_hits_and_a_title_match_comes_before_a_body_match() {
    let world = world().await;
    for number in 0..9 {
        let page = a_page(&world, &world.vega, &format!("Note {number}"), "About the relay.").await;
        an_entry(&world, &page, &format!("Link {number}"), "http://relay.local", "", "").await;
    }
    a_page(&world, &world.vega, "Relay", "Newest.").await;

    let hits = found(&world, "relay").await;

    let pages: Vec<&str> = hits.iter().filter(|hit| hit.kind == SearchHitKind::Page).map(|hit| hit.title.as_str()).collect();
    assert_eq!((pages.len(), pages[0]), (PER_KIND, "Relay"));
    assert_eq!(hits.iter().filter(|hit| hit.kind == SearchHitKind::Entry).count(), PER_KIND);
}
