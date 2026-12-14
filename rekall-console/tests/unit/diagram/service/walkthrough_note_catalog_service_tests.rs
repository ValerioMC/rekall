use rekall_core::diagram::WalkthroughAnswer;
use rekall_core::{EventBus, Services};
use rekall_kernel::Instant;
use rekall_store::{company, diagram, project, ProjectStatus};

use super::*;

const DOCUMENT: &str = r#"{"sheets":[{"mermaid":"sequenceDiagram\n  participant S as Shop\n  participant P as Pay\n  S->>P: charge\n  P-->>S: receipt"}]}"#;

struct World {
    service: WalkthroughNoteCatalogService,
    services: Services,
    diagram_id: Id,
}

async fn world() -> World {
    let database = rekall_store::open_in_memory().await.unwrap();
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&database.conn).await.unwrap();
    let project = project::Model {
        id: Id::random(), label: "app".into(), title: "App".into(), status: ProjectStatus::Active, icon: "folder".into(),
        description: None, blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, task_key: String::new(), company_id: company.id,
        created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(&database.conn).await.unwrap();
    let diagram = diagram::Model { id: Id::random(), project_id: project.id, task_id: None, title: "Checkout".into(), question: String::new(), kinds: "SEQUENCE".into(), walkthrough: false, document_json: DOCUMENT.into(), commit_hash: None, created_at: now, updated_at: now };
    diagram.clone().into_active_model().insert(&database.conn).await.unwrap();
    let services = Services::new(ctx.clone(), std::sync::Arc::new(rekall_core::check::ScriptedCheckRunner::new()));
    World { service: WalkthroughNoteCatalogService::new(ctx), services, diagram_id: diagram.id }
}

fn pin(message: &str, body: &str) -> AddWalkthroughNote {
    AddWalkthroughNote { sheet: 0, message: message.into(), body: body.into() }
}

#[tokio::test]
async fn a_person_pins_a_note_on_a_step_and_edits_it() {
    let world = world().await;

    let added = world.service.add(world.diagram_id, pin("#2", " Check the receipt total. ")).await.unwrap();
    let edited = world.service.edit(world.diagram_id, added.id, "Compare with the order total.").await.unwrap();

    assert_eq!((added.message.as_str(), added.author, added.question), ("#2", WalkthroughNoteAuthor::Person, None));
    assert_eq!(added.body, "Check the receipt total.");
    assert_eq!(edited.body, "Compare with the order total.");
    assert_eq!(world.services.walkthrough_notes.list(world.diagram_id).await.unwrap(), vec![edited]);
}

#[tokio::test]
async fn a_note_on_a_missing_step_or_too_long_is_refused() {
    let world = world().await;

    let missing = world.service.add(world.diagram_id, pin("#9", "Here.")).await.unwrap_err();
    let long = world.service.add(world.diagram_id, pin("#1", &"x".repeat(NOTE_MAX_CHARACTERS + 1))).await.unwrap_err();
    let blank = world.service.add(world.diagram_id, pin("#1", "  ")).await.unwrap_err();

    assert!(missing.to_string().contains("no step #9"), "{missing}");
    assert!(long.to_string().contains("at most 2000"), "{long}");
    assert!(blank.to_string().contains("cannot be blank"), "{blank}");
}

#[tokio::test]
async fn a_session_answer_is_never_rewritten_but_can_be_removed() {
    let world = world().await;
    let answer = WalkthroughAnswer { diagram_id: world.diagram_id, sheet: 0, message: "#1".into(), question: "Why?".into(), answer: "Because.".into() };
    let answered = world.services.walkthrough_notes.answer(answer).await.unwrap();

    let refused = world.service.edit(world.diagram_id, answered.id, "Rewritten.").await.unwrap_err();
    world.service.remove(world.diagram_id, answered.id).await.unwrap();

    assert!(matches!(refused, RekallError::Conflict(_)));
    assert!(world.services.walkthrough_notes.list(world.diagram_id).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_note_is_reached_only_through_its_own_diagram() {
    let world = world().await;
    let added = world.service.add(world.diagram_id, pin("#1", "Here.")).await.unwrap();

    let elsewhere = world.service.remove(Id::random(), added.id).await.unwrap_err();

    assert!(matches!(elsewhere, RekallError::NotFound(_)));
}
