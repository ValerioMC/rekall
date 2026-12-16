use rekall_kernel::Instant;
use rekall_store::{
    company, external_connection, knowledge_coverage, project_component, project_connection, project_section, section_context,
    section_coordinate, BlueprintSnapshot, ConnectionKind, KnowledgeAction, KnowledgeSnapshot, KnowledgeSubject, ProjectStatus,
};
use sea_orm::EntityTrait;

use super::*;
use crate::knowledge::{BlueprintEdit, ComponentEdit, CoordinateEdit, PageEdit, ProposedEdit};
use crate::EventBus;

const DASHBOARD: &str = "https://grafana.vega.example/d/payments";

struct World {
    service: KnowledgeProposalService,
    database: rekall_store::Database,
    vega: project::Model,
    monitor: task::Model,
}

async fn world() -> World {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = a_project(db, company.id, "vega", "VG").await;
    let orion = a_project(db, company.id, "orion", "OR").await;
    let monitor = a_task(db, vega.id, "monitor", "VG-12").await;
    a_task(db, vega.id, "alerts", "VG-30").await;
    a_task(db, orion.id, "other", "OR-1").await;

    let general = section_context::Model { id: Id::random(), project_id: vega.id, title: "General".into(), position: 0, created_at: now, updated_at: now };
    general.clone().into_active_model().insert(db).await.unwrap();
    let setup = project_section::Model {
        id: Id::random(), project_id: vega.id, context_id: general.id, title: "Setup".into(), body_markdown: "Install staging.".into(),
        position: 0, created_at: now, updated_at: now,
    };
    setup.clone().into_active_model().insert(db).await.unwrap();
    let connection = external_connection::Model::new("grafana".into(), "Grafana".into(), ConnectionKind::Grafana, Some("https://grafana.vega.example".into()), now);
    connection.clone().into_active_model().insert(db).await.unwrap();
    let binding = project_connection::Model::new(vega.id, connection.id, "grafana".into(), None, now);
    binding.into_active_model().insert(db).await.unwrap();
    let local = section_coordinate::Model {
        id: Id::random(), project_id: vega.id, section_id: setup.id, name: "Local API".into(), address: "http://localhost:8080".into(),
        environment: "local".into(), note: "After make up".into(), project_connection_id: None, source_task_id: None, position: 0,
        created_at: now, updated_at: now,
    };
    local.into_active_model().insert(db).await.unwrap();
    let api = project_component::Model {
        id: Id::random(), project_id: vega.id, name: "api".into(), folder: "/work/vega/api".into(), summary: "Takes payments.".into(),
        description: "About the api.".into(), position: 0, created_at: now, updated_at: now,
    };
    api.into_active_model().insert(db).await.unwrap();

    let service = KnowledgeProposalService::new(Ctx::new(database.conn.clone(), EventBus::new()));
    World { service, database, vega, monitor }
}

async fn a_project(db: &sea_orm::DatabaseConnection, company_id: Id, label: &str, key: &str) -> project::Model {
    let now = Instant::now();
    let project = project::Model {
        id: Id::random(), label: label.into(), title: label.into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: Some("The brief.".into()), repo_folder: Some("/work/vega".into()), auto_commit: false, main_branch: None,
        pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: key.into(), company_id, created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    project
}

async fn a_task(db: &sea_orm::DatabaseConnection, project_id: Id, label: &str, code: &str) -> task::Model {
    let mut task = task::Model::new(label.into(), label.into(), project_id, Instant::now());
    task.code = code.into();
    task.clone().into_active_model().insert(db).await.unwrap();
    task
}

fn page(action: KnowledgeAction, title: &str, body: Option<&str>) -> ProposedEdit {
    ProposedEdit::Page(PageEdit { action, title: Some(title.into()), new_title: None, area: None, body: body.map(str::to_string) })
}

fn entry(action: KnowledgeAction, name: &str, environment: &str) -> CoordinateEdit {
    CoordinateEdit {
        action, name: Some(name.into()), environment: Some(environment.into()), page: None, address: None, note: None, connection: None,
    }
}

fn component(action: KnowledgeAction, name: &str) -> ComponentEdit {
    ComponentEdit { action, name: Some(name.into()), folder: None, summary: None, description: None }
}

fn because(edit: ProposedEdit) -> ProposedChange {
    ProposedChange { edit, reason: Some("VG-12 set up monitoring.".into()), sources: vec![] }
}

fn of(changes: Vec<ProposedEdit>) -> KnowledgeProposal {
    KnowledgeProposal { changes: changes.into_iter().map(because).collect(), covered: vec![], replace: false, restructure: false }
}

fn dashboard_on(page: &str) -> ProposedEdit {
    ProposedEdit::Coordinate(CoordinateEdit {
        page: Some(page.into()),
        address: Some(DASHBOARD.into()),
        connection: Some("Grafana".into()),
        ..entry(KnowledgeAction::Add, "Payments dashboard", "production")
    })
}

async fn from_the_task(world: &World, proposal: KnowledgeProposal) -> Result<KnowledgeProposed> {
    world.service.propose(None, Some("VG-12"), proposal).await
}

async fn waiting(world: &World) -> Vec<knowledge_change::Model> {
    repo::knowledge_change::list_pending_of_project(&world.database.conn, world.vega.id).await.unwrap()
}

async fn setup_body(world: &World) -> String {
    repo::project_section::list_of_project(&world.database.conn, world.vega.id).await.unwrap()[0].body_markdown.clone()
}

async fn refusal(world: &World, edit: ProposedEdit) -> String {
    let refused = from_the_task(world, of(vec![edit])).await.unwrap_err();
    assert!(waiting(world).await.is_empty());
    refused.message().to_string()
}

#[tokio::test]
async fn a_session_records_a_new_page_its_entry_and_a_rewrite_and_no_page_changes() {
    let world = world().await;
    let monitoring = ProposedEdit::Page(PageEdit {
        action: KnowledgeAction::Add, title: Some("Monitoring".into()), new_title: None, area: Some("Operations".into()),
        body: Some("Watched in Grafana.".into()),
    });
    let proposal = KnowledgeProposal {
        covered: vec!["VG-12".into()],
        ..of(vec![monitoring, dashboard_on("monitoring"), page(KnowledgeAction::Rewrite, "setup", Some("Run it locally."))])
    };

    let proposed = from_the_task(&world, proposal).await.unwrap();

    assert_eq!(proposed.project_anchor, "project:vega");
    assert_eq!(proposed.covered, ["VG-12"]);
    assert_eq!(proposed.waiting.iter().map(|change| change.title.as_str()).collect::<Vec<_>>(), ["Monitoring", "Payments dashboard (production)", "Setup"]);
    assert!(proposed.recorded.iter().all(|one| !one.replaced && one.change.source_task_codes == ["VG-12"]));
    let Some(KnowledgeSnapshot::Coordinate(dashboard)) = &proposed.waiting[1].after else { panic!("an entry") };
    assert_eq!((dashboard.page.as_str(), dashboard.page_id, dashboard.connection.as_deref()), ("Monitoring", None, Some("grafana")));
    let Some(KnowledgeSnapshot::Page(before)) = &proposed.waiting[2].before else { panic!("a page") };
    assert_eq!((before.title.as_str(), before.area.as_str(), before.body.as_str()), ("Setup", "General", "Install staging."));
    assert_eq!(setup_body(&world).await, "Install staging.");
    assert_eq!(repo::project_section::list_of_project(&world.database.conn, world.vega.id).await.unwrap().len(), 1);
    assert!(repo::knowledge_coverage::find_of_task(&world.database.conn, world.monitor.id).await.unwrap().is_some());
}

#[tokio::test]
async fn a_second_change_to_a_waiting_record_is_refused_naming_it_until_it_replaces_it() {
    let world = world().await;
    from_the_task(&world, of(vec![page(KnowledgeAction::Rewrite, "Setup", Some("First."))])).await.unwrap();
    let again = KnowledgeProposal {
        changes: vec![ProposedChange { sources: vec!["VG-30".into()], ..because(page(KnowledgeAction::Rewrite, "SETUP", Some("Second."))) }],
        covered: vec![],
        replace: false,
        restructure: false,
    };

    let refused = world.service.propose(Some(&ProjectRef::bare("vega")), None, again.clone()).await.unwrap_err();
    let replaced = world.service.propose(Some(&ProjectRef::bare("vega")), None, KnowledgeProposal { replace: true, ..again }).await.unwrap();

    assert!(refused.is_illegal_argument());
    assert!(refused.message().contains("already waiting on the page 'Setup': rewrite, from VG-12"), "{refused}");
    let now = waiting(&world).await;
    assert_eq!((now.len(), replaced.recorded[0].replaced), (1, true));
    assert_eq!(now[0].source_task_codes.0, ["VG-12", "VG-30"]);
    let Some(KnowledgeSnapshot::Page(after)) = &now[0].after_snapshot else { panic!("a page") };
    assert_eq!(after.body, "Second.");
}

#[tokio::test]
async fn a_replacement_keeps_the_record_the_waiting_change_started_from() {
    let world = world().await;
    from_the_task(&world, of(vec![page(KnowledgeAction::Rewrite, "Setup", Some("First."))])).await.unwrap();
    let edited = repo::project_section::list_of_project(&world.database.conn, world.vega.id).await.unwrap().remove(0);
    let by_hand = project_section::Model { body_markdown: "Edited by hand.".into(), ..edited.clone() };
    repo::update_if_changed(&world.database.conn, &edited, by_hand, Instant::now()).await.unwrap();

    from_the_task(&world, KnowledgeProposal { replace: true, ..of(vec![page(KnowledgeAction::Remove, "Setup", None)]) }).await.unwrap();

    let change = waiting(&world).await.remove(0);
    let Some(KnowledgeSnapshot::Page(before)) = change.before_snapshot else { panic!("a page") };
    assert_eq!((change.action, before.body.as_str(), change.after_snapshot), (KnowledgeAction::Remove, "Install staging.", None));
}

#[tokio::test]
async fn one_refused_change_records_nothing_of_the_call() {
    let world = world().await;
    let proposal = KnowledgeProposal {
        covered: vec!["VG-12".into()],
        ..of(vec![page(KnowledgeAction::Add, "Monitoring", Some("Watched.")), page(KnowledgeAction::Rewrite, "Ghost", Some("x"))])
    };

    let refused = from_the_task(&world, proposal).await.unwrap_err();

    assert!(refused.message().starts_with("Change 2: No page is titled 'Ghost'."), "{refused}");
    assert!(refused.message().ends_with("Nothing was recorded."), "{refused}");
    assert!(waiting(&world).await.is_empty());
    assert!(knowledge_coverage::Entity::find().all(&world.database.conn).await.unwrap().is_empty());
}

#[tokio::test]
async fn tasks_can_be_marked_read_with_no_change_and_only_the_projects_own() {
    let world = world().await;
    let read = |covered: &str| KnowledgeProposal { changes: vec![], covered: vec![covered.into()], replace: false, restructure: false };

    let marked = world.service.propose(Some(&ProjectRef::bare("vega")), None, read(" VG-30 ")).await.unwrap();
    let again = world.service.propose(Some(&ProjectRef::bare("vega")), None, read("VG-30")).await;
    let foreign = from_the_task(&world, read("OR-1")).await.unwrap_err();
    let empty = from_the_task(&world, KnowledgeProposal::default()).await.unwrap_err();

    assert_eq!((marked.covered, marked.waiting.len()), (vec!["VG-30".to_string()], 0));
    assert!(again.is_ok());
    assert!(foreign.message().contains("`project:vega` has no task 'OR-1'"), "{foreign}");
    assert!(empty.message().contains("Nothing to record"), "{empty}");
    assert_eq!(knowledge_coverage::Entity::find().all(&world.database.conn).await.unwrap().len(), 1);
}

#[tokio::test]
async fn a_change_needs_a_reason_and_sources_the_project_has() {
    let world = world().await;
    let silent = ProposedChange { reason: Some("  ".into()), ..because(page(KnowledgeAction::Remove, "Setup", None)) };
    let long = ProposedChange { reason: Some("r".repeat(1_001)), ..silent.clone() };
    let foreign = ProposedChange { sources: vec!["OR-1".into()], ..because(page(KnowledgeAction::Remove, "Setup", None)) };

    for (change, expected) in [(silent, "needs a reason"), (long, "capped at 1000"), (foreign, "has no task 'OR-1'")] {
        let refused = from_the_task(&world, KnowledgeProposal { changes: vec![change], covered: vec![], replace: false, restructure: false }).await.unwrap_err();
        assert!(refused.message().contains(expected), "{refused}");
    }
}

#[tokio::test]
async fn an_add_needs_a_free_name_and_a_rewrite_or_removal_an_existing_record() {
    let world = world().await;
    let add_existing_entry = ProposedEdit::Coordinate(CoordinateEdit {
        page: Some("Setup".into()), address: Some("http://localhost:9090".into()), ..entry(KnowledgeAction::Add, "local api", "LOCAL")
    });

    assert!(refusal(&world, page(KnowledgeAction::Add, "setup", Some("x"))).await.contains("already has a page titled 'Setup'"));
    assert!(refusal(&world, page(KnowledgeAction::Remove, "Ghost", None)).await.contains("No page is titled 'Ghost'"));
    assert!(refusal(&world, add_existing_entry).await.contains("already has an entry named 'Local API'"));
    assert!(refusal(&world, ProposedEdit::Coordinate(entry(KnowledgeAction::Remove, "Local API", "production"))).await.contains("No entry is named"));
    assert!(refusal(&world, ProposedEdit::Component(component(KnowledgeAction::Remove, "ghost"))).await.contains("No component is named 'ghost'"));
}

#[tokio::test]
async fn the_rules_of_the_real_writers_apply_to_every_proposal() {
    let world = world().await;
    let secret = ProposedEdit::Coordinate(CoordinateEdit {
        page: Some("Setup".into()), address: Some("https://admin:hunter2@x.example".into()), ..entry(KnowledgeAction::Add, "Admin", "")
    });
    let nowhere = ProposedEdit::Coordinate(CoordinateEdit {
        page: Some("Ghost".into()), address: Some(DASHBOARD.into()), ..entry(KnowledgeAction::Add, "Admin", "")
    });
    let unbound = ProposedEdit::Coordinate(CoordinateEdit {
        page: Some("Setup".into()), address: Some(DASHBOARD.into()), connection: Some("jira".into()), ..entry(KnowledgeAction::Add, "Admin", "")
    });
    let pageless = ProposedEdit::Coordinate(CoordinateEdit { address: Some(DASHBOARD.into()), ..entry(KnowledgeAction::Add, "Admin", "") });
    let bodiless = page(KnowledgeAction::Add, "Monitoring", None);
    let too_long = page(KnowledgeAction::Rewrite, "Setup", Some(&"b".repeat(100_001)));
    let bare_component = ProposedEdit::Component(component(KnowledgeAction::Add, "relay"));
    let doubled_component = ProposedEdit::Component(ComponentEdit {
        folder: Some("api".into()), summary: Some("Forwards.".into()), description: Some("About it.".into()),
        ..component(KnowledgeAction::Add, "relay")
    });
    let removed_blueprint = ProposedEdit::Blueprint(BlueprintEdit { action: KnowledgeAction::Remove, body: None });
    let empty_blueprint = ProposedEdit::Blueprint(BlueprintEdit { action: KnowledgeAction::Rewrite, body: Some("  ".into()) });

    for (edit, expected) in [
        (secret, "keep the credential in Connections"),
        (nowhere, "No page is titled 'Ghost' and no waiting change adds one"),
        (unbound, "binds no connection labelled 'jira'. It binds: grafana."),
        (pageless, "needs the `page` it sits on"),
        (bodiless, "needs a body"),
        (too_long, "capped at 100000"),
        (bare_component, "A component needs a folder."),
        (doubled_component, "already has the component 'api' under that name or folder"),
        (removed_blueprint, "only be rewritten"),
        (empty_blueprint, "needs its `body`"),
    ] {
        let message = refusal(&world, edit).await;
        assert!(message.contains(expected), "{expected}: {message}");
    }
}

#[tokio::test]
async fn a_rewrite_keeps_what_it_leaves_out_and_a_page_may_be_renamed_and_moved() {
    let world = world().await;
    let renamed = ProposedEdit::Page(PageEdit {
        action: KnowledgeAction::Rewrite, title: Some("Setup".into()), new_title: Some("Local setup".into()), area: Some("Development".into()), body: None,
    });
    let moved_note = ProposedEdit::Coordinate(CoordinateEdit { note: Some(String::new()), ..entry(KnowledgeAction::Rewrite, "local api", "local") });
    let brief = ProposedEdit::Blueprint(BlueprintEdit { action: KnowledgeAction::Rewrite, body: Some("Shorter.".into()) });
    let moved_folder = ProposedEdit::Component(ComponentEdit { folder: Some("services/api".into()), ..component(KnowledgeAction::Rewrite, "API") });

    let proposed = from_the_task(&world, of(vec![renamed, moved_note, brief, moved_folder])).await.unwrap();

    let after: Vec<KnowledgeSnapshot> = proposed.waiting.iter().filter_map(|change| change.after.clone()).collect();
    let [KnowledgeSnapshot::Page(page), KnowledgeSnapshot::Coordinate(local), KnowledgeSnapshot::Blueprint(blueprint), KnowledgeSnapshot::Component(api)] = after.as_slice() else {
        panic!("a page, an entry, the blueprint and a component: {after:?}")
    };
    assert_eq!((page.title.as_str(), page.area.as_str(), page.body.as_str()), ("Local setup", "Development", "Install staging."));
    assert_eq!((local.page.as_str(), local.address.as_str(), local.note.as_str()), ("Setup", "http://localhost:8080", ""));
    assert_eq!(blueprint.markdown, "Shorter.");
    assert_eq!((api.folder.as_str(), api.summary.as_str()), ("/work/vega/services/api", "Takes payments."));
    assert_eq!(proposed.waiting[2].before, Some(KnowledgeSnapshot::Blueprint(BlueprintSnapshot { markdown: "The brief.".into() })));
    assert_eq!(proposed.waiting[2].subject, KnowledgeSubject::Blueprint);
}

#[tokio::test]
async fn a_new_component_is_proposed_with_its_folder_taken_from_the_projects_and_none_is_created() {
    let world = world().await;
    let relay = ProposedEdit::Component(ComponentEdit {
        folder: Some("services/relay".into()), summary: Some("Forwards alerts.".into()), description: Some("About it.".into()),
        ..component(KnowledgeAction::Add, "relay")
    });

    let proposed = from_the_task(&world, of(vec![relay])).await.unwrap();

    let change = &proposed.waiting[0];
    assert_eq!((change.action, change.title.as_str(), change.before.as_ref()), (KnowledgeAction::Add, "relay", None));
    assert!(matches!(&change.after, Some(KnowledgeSnapshot::Component(after)) if after.folder == "/work/vega/services/relay"));
    let held = repo::project_component::list_of_project(&world.database.conn, world.vega.id).await.unwrap();
    assert_eq!(held.len(), 1);
}
