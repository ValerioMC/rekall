use rekall_core::knowledge::KnowledgeAction::{Add, Remove, Rewrite};
use rekall_store::repository as repo;

use super::*;
use crate::knowledge::ChangeBlocker;

use crate::knowledge::test_world::*;

const DASHBOARD: &str = "https://grafana.vega.example/d/payments";

fn monitoring() -> rekall_core::knowledge::ProposedEdit {
    placed_page(Add, "Monitoring", None, "Operations", Some("Watched in Grafana."))
}

fn dashboard() -> rekall_core::knowledge::ProposedEdit {
    entry(Add, "Payments dashboard", "production", Some("Monitoring"), Some(DASHBOARD))
}

fn setup_page(body: &str) -> (String, String, String) {
    ("Setup".into(), "General".into(), body.into())
}

fn conflict(refused: RekallError) -> String {
    assert!(matches!(refused, RekallError::Conflict(_)), "{refused:?}");
    refused.message().to_string()
}

#[tokio::test]
async fn accepting_writes_the_page_and_its_entry_and_rejecting_changes_nothing() {
    let world = world().await;
    let ids = world.propose(vec![monitoring(), dashboard(), page(Rewrite, "Setup", Some("Run it locally."))]).await;

    world.decisions.accept(ids[0]).await.unwrap();
    let accepted = world.decisions.accept(ids[1]).await.unwrap();
    let rejected = world.decisions.reject(ids[2]).await.unwrap();

    assert_eq!((accepted.state, rejected.state), (KnowledgeChangeState::Accepted, KnowledgeChangeState::Rejected));
    assert!(accepted.decided_at.is_some());
    assert_eq!(
        world.pages().await,
        [setup_page("Install staging."), ("Monitoring".into(), "Operations".into(), "Watched in Grafana.".into())]
    );
    let added = repo::section_coordinate::list_of_project(&world.database.conn, world.project_id).await.unwrap().remove(1);
    assert_eq!((added.name.as_str(), added.source_task_id), ("Payments dashboard", Some(world.task_id)));
    let listed = world.listed().await;
    assert_eq!((listed.pending.len(), listed.settled.len()), (0, 3));
    assert!(conflict(world.decisions.accept(ids[2]).await.unwrap_err()).contains("already rejected"));
    assert!(conflict(world.decisions.reject(ids[0]).await.unwrap_err()).contains("already accepted"));
}

#[tokio::test]
async fn a_change_to_a_page_edited_by_hand_is_out_of_date_and_cannot_be_accepted() {
    let world = world().await;
    let ids = world.propose(vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;
    assert!(!world.listed().await.pending[0].stale);

    world.edit_setup_by_hand().await;

    assert!(world.listed().await.pending[0].stale);
    assert!(conflict(world.decisions.accept(ids[0]).await.unwrap_err()).contains("out of date"));
    assert_eq!(world.pages().await, [setup_page("Edited by hand.")]);
    assert_eq!(world.listed().await.pending.len(), 1);
}

#[tokio::test]
async fn an_add_is_out_of_date_once_its_record_exists() {
    let world = world().await;
    world.propose(vec![monitoring()]).await;
    let by_hand = crate::section::ProjectSectionCommand { title: Some("monitoring".into()), ..Default::default() };

    world.writers.pages.create(world.project_id, by_hand).await.unwrap();

    assert!(world.listed().await.pending[0].stale);
}

#[tokio::test]
async fn an_entry_waits_for_its_new_page_and_says_when_that_page_was_rejected() {
    let world = world().await;
    let ids = world.propose(vec![monitoring(), dashboard()]).await;
    let waiting = world.listed().await.pending.remove(1);
    assert_eq!(waiting.blocker, Some(ChangeBlocker::PageWaiting { change_id: ids[0], page: "Monitoring".into() }));
    assert!(conflict(world.decisions.accept(ids[1]).await.unwrap_err()).contains("Accept the new page 'Monitoring' first"));

    world.decisions.reject(ids[0]).await.unwrap();

    let held = world.listed().await.pending.remove(0);
    assert_eq!((held.stale, held.blocker), (false, Some(ChangeBlocker::PageRejected { page: "Monitoring".into() })));
    assert!(conflict(world.decisions.accept(ids[1]).await.unwrap_err()).contains("was rejected"));
    assert!(conflict(world.decisions.accept_all(world.project_id).await.unwrap_err()).contains("(its page was rejected)"));
}

#[tokio::test]
async fn accepting_all_applies_pages_before_entries_and_removals_last() {
    let world = world().await;
    world
        .propose(vec![
            monitoring(),
            dashboard(),
            entry(Rewrite, "Local API", "local", Some("Monitoring"), Some("http://localhost:9090")),
            placed_page(Remove, "Setup", None, "General", None),
            component(Rewrite, Some("Takes and settles payments.")),
            blueprint("Shorter."),
        ])
        .await;

    let accepted = world.decisions.accept_all(world.project_id).await.unwrap();

    assert_eq!(accepted.len(), 6);
    assert_eq!(world.pages().await, [("Monitoring".to_string(), "Operations".to_string(), "Watched in Grafana.".to_string())]);
    assert_eq!(world.areas().await, ["Operations"], "the area the removal emptied is gone and the new one was created");
    assert_eq!(
        world.entries().await,
        [
            ("Monitoring".to_string(), "Payments dashboard".to_string(), DASHBOARD.to_string()),
            ("Monitoring".to_string(), "Local API".to_string(), "http://localhost:9090".to_string()),
        ],
        "the entry moved off the page before the page was removed"
    );
    assert_eq!(world.project().await.blueprint_markdown.as_deref(), Some("Shorter."));
    let api = repo::project_component::require(&world.database.conn, world.component_id).await.unwrap();
    assert_eq!(api.summary, "Takes and settles payments.");
    assert!(world.listed().await.pending.is_empty());
}

#[tokio::test]
async fn a_renamed_and_moved_page_takes_its_pending_entry_changes_with_it_and_removals_delete() {
    let world = world().await;
    world
        .propose(vec![
            placed_page(Rewrite, "Setup", Some("Local setup"), "Development", None),
            entry(Remove, "Local API", "local", None, None),
            component(Remove, None),
        ])
        .await;

    world.decisions.accept_all(world.project_id).await.unwrap();

    assert_eq!(world.pages().await, [("Local setup".to_string(), "Development".to_string(), "Install staging.".to_string())]);
    assert_eq!(world.areas().await, ["Development"]);
    assert!(world.entries().await.is_empty());
    assert!(repo::project_component::find_by_id(&world.database.conn, world.component_id).await.unwrap().is_none());
}

#[tokio::test]
async fn accepting_all_applies_nothing_when_one_change_is_out_of_date_and_names_it() {
    let world = world().await;
    world.propose(vec![monitoring(), page(Rewrite, "Setup", Some("Run it locally.")), blueprint("Shorter.")]).await;
    world.edit_setup_by_hand().await;

    let message = conflict(world.decisions.accept_all(world.project_id).await.unwrap_err());

    assert!(message.contains("Nothing was accepted") && message.contains("Setup (out of date)"), "{message}");
    assert_eq!(world.pages().await, [setup_page("Edited by hand.")]);
    assert_eq!(world.project().await.blueprint_markdown.as_deref(), Some("The brief."));
    assert_eq!(world.listed().await.pending.len(), 3);
}

#[tokio::test]
async fn a_write_refused_halfway_through_a_batch_leaves_nothing_applied() {
    let world = world().await;
    world
        .propose(vec![
            monitoring(),
            placed_page(Rewrite, "Setup", Some("Monitoring"), "General", None),
        ])
        .await;

    let message = conflict(world.decisions.accept_all(world.project_id).await.unwrap_err());

    assert!(message.contains("could not be applied"), "{message}");
    assert_eq!(world.pages().await, [setup_page("Install staging.")]);
    assert_eq!(world.listed().await.pending.len(), 2);
}

#[tokio::test]
async fn rejecting_all_settles_every_waiting_change_and_the_counts_follow() {
    let world = world().await;
    world.propose(vec![monitoring(), blueprint("Shorter.")]).await;
    let counted = world.changes.pending_counts().await.unwrap();
    assert_eq!((counted[0].project_id, counted[0].count), (world.project_id, 2));

    let rejected = world.decisions.reject_all(world.project_id).await.unwrap();

    assert_eq!(rejected.len(), 2);
    assert!(world.changes.pending_counts().await.unwrap().is_empty());
    assert_eq!(world.pages().await, [setup_page("Install staging.")]);
}

fn relay() -> rekall_core::knowledge::ProposedEdit {
    rekall_core::knowledge::ProposedEdit::Component(rekall_core::knowledge::ComponentEdit {
        action: Add, name: Some("relay".into()), folder: Some("/work/relay".into()), summary: Some("Forwards alerts.".into()),
        description: Some("About the relay.".into()),
    })
}

async fn components(world: &World) -> Vec<(String, String, String)> {
    let rows = repo::project_component::list_of_project(&world.database.conn, world.project_id).await.unwrap();
    rows.into_iter().map(|component| (component.name, component.folder, component.summary)).collect()
}

#[tokio::test]
async fn accepting_a_new_component_creates_it_and_keeps_no_version() {
    let world = world().await;
    let ids = world.propose(vec![relay()]).await;
    assert!(!world.listed().await.pending[0].stale);

    let accepted = world.decisions.accept(ids[0]).await.unwrap();

    assert_eq!(accepted.state, KnowledgeChangeState::Accepted);
    let created = components(&world).await.remove(1);
    assert_eq!(created, ("relay".into(), "/work/relay".into(), "Forwards alerts.".into()));
    let rows = repo::project_component::list_of_project(&world.database.conn, world.project_id).await.unwrap();
    assert!(world.versions.list(rows[1].id).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_new_component_is_out_of_date_once_another_one_holds_its_folder() {
    let world = world().await;
    let ids = world.propose(vec![relay()]).await;
    let by_hand = crate::component::ProjectComponentCommand { folder: Some("/work/relay".into()), name: Some("alerts".into()), ..Default::default() };

    world.writers.components.create(world.project_id, by_hand).await.unwrap();

    assert!(world.listed().await.pending[0].stale);
    assert!(conflict(world.decisions.accept(ids[0]).await.unwrap_err()).contains("out of date"));
    assert_eq!(components(&world).await.len(), 2);
}
