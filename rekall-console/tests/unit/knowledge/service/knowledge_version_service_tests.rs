use rekall_core::knowledge::KnowledgeAction::{Add, Remove, Rewrite};
use rekall_store::repository as repo;
use rekall_store::KnowledgeSubject;

use super::*;

use crate::knowledge::test_world::*;

async fn accept_each(world: &World, edits: Vec<rekall_core::knowledge::ProposedEdit>) {
    for edit in edits {
        let ids = world.propose(vec![edit]).await;
        world.decisions.accept(ids[0]).await.unwrap();
    }
}

#[tokio::test]
async fn an_accepted_rewrite_keeps_the_page_and_its_entries_and_a_restore_puts_both_back() {
    let world = world().await;
    accept_each(&world, vec![page(Rewrite, "Setup", Some("Run it locally.")), entry(Remove, "Local API", "local", None, None)]).await;
    let kept = world.versions.list(world.setup_id).await.unwrap();
    assert_eq!(
        kept.iter().map(|version| version.reason.as_str()).collect::<Vec<_>>(),
        ["Replaced by an accepted entry removal", "Replaced by an accepted rewrite"]
    );
    assert_eq!((kept[1].subject, kept[1].source_task_codes.as_slice()), (KnowledgeSubject::Page, ["VG-12".to_string()].as_slice()));
    let waiting = world.propose(vec![page(Rewrite, "Setup", Some("Again."))]).await;

    world.versions.restore(kept[1].id).await.unwrap();

    assert_eq!(world.pages().await[0].2, "Install staging.");
    assert_eq!(world.entries().await.len(), 1);
    let after = world.versions.list(world.setup_id).await.unwrap();
    assert_eq!((after.len(), after[0].reason.as_str()), (3, "Replaced by a restore"));
    let pending = world.listed().await.pending;
    assert_eq!((pending[0].change.id, pending[0].stale), (waiting[0], true), "a restore puts the waiting change out of date");
}

#[tokio::test]
async fn a_record_keeps_its_last_five_versions() {
    let world = world().await;
    let rewrites = (1..=7).map(|number| page(Rewrite, "Setup", Some(&format!("Text {number}.")))).collect();

    accept_each(&world, rewrites).await;

    let kept = world.versions.list(world.setup_id).await.unwrap();
    assert_eq!(kept.len(), 5);
    let VersionSnapshot::Page(latest) = &kept[0].snapshot else { panic!("a page") };
    let VersionSnapshot::Page(oldest) = &kept[4].snapshot else { panic!("a page") };
    assert_eq!((latest.body.as_str(), oldest.body.as_str()), ("Text 6.", "Text 2."));
}

#[tokio::test]
async fn a_removed_page_comes_back_with_its_entries_from_its_settled_change() {
    let world = world().await;
    accept_each(&world, vec![page(Remove, "Setup", None)]).await;
    let settled = world.listed().await.settled.remove(0);
    let version = settled.restorable_version_id.expect("the removal can be undone");
    assert!(world.pages().await.is_empty() && world.areas().await.is_empty());

    world.versions.restore(version).await.unwrap();

    assert_eq!(world.pages().await, [("Setup".to_string(), "General".to_string(), "Install staging.".to_string())]);
    assert_eq!(world.entries().await[0].1, "Local API");
    assert!(repo::project_section::find_by_id(&world.database.conn, world.setup_id).await.unwrap().is_some(), "under the id it had");
    assert_eq!(world.listed().await.settled[0].restorable_version_id, None);
}

#[tokio::test]
async fn a_component_and_the_blueprint_are_restored_too() {
    let world = world().await;
    accept_each(&world, vec![component(Rewrite, Some("Settles payments.")), blueprint("Shorter."), component(Remove, None)]).await;
    let components = world.versions.list(world.component_id).await.unwrap();
    let blueprints = world.versions.list(world.project_id).await.unwrap();

    world.versions.restore(components[1].id).await.unwrap();
    world.versions.restore(blueprints[0].id).await.unwrap();

    let api = repo::project_component::require(&world.database.conn, world.component_id).await.unwrap();
    assert_eq!(api.summary, "Takes payments.");
    assert_eq!(world.project().await.blueprint_markdown.as_deref(), Some("The brief."));
    assert_eq!(world.versions.list(world.project_id).await.unwrap().len(), 2);
}

#[tokio::test]
async fn a_restore_is_refused_when_its_title_was_taken_since() {
    let world = world().await;
    accept_each(&world, vec![page(Remove, "Setup", None), page(Add, "Setup", Some("Another."))]).await;
    let removal = world.versions.list(world.setup_id).await.unwrap().remove(0);

    let refused = world.versions.restore(removal.id).await.unwrap_err();

    assert!(refused.message().contains("already has a section titled 'Setup'"), "{refused}");
}

#[tokio::test]
async fn a_persons_own_saves_keep_nothing_and_their_delete_takes_the_history() {
    let world = world().await;
    world.edit_setup_by_hand().await;
    assert!(world.versions.list(world.setup_id).await.unwrap().is_empty());
    accept_each(&world, vec![page(Rewrite, "Setup", Some("Run it locally.")), component(Rewrite, Some("Settles."))]).await;

    world.writers.pages.delete(world.setup_id).await.unwrap();
    world.writers.components.delete(world.component_id).await.unwrap();

    assert!(world.versions.list(world.setup_id).await.unwrap().is_empty());
    assert!(world.versions.list(world.component_id).await.unwrap().is_empty());
}
