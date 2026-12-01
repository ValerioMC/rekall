use rekall_core::knowledge::KnowledgeAction::{Add, Remove, Rewrite};
use rekall_core::knowledge::KnowledgeChangeStatus;

use super::*;

use crate::knowledge::test_world::*;

async fn applied_restructure(world: &World, edits: Vec<rekall_core::knowledge::ProposedEdit>) -> (Id, Vec<Id>) {
    let (run_id, ids) = world.propose_restructure(edits).await;
    world.decisions.accept_run(run_id).await.unwrap();
    (run_id, ids)
}

async fn statuses(world: &World) -> Vec<KnowledgeChangeStatus> {
    world.listed().await.settled.iter().rev().map(|settled| settled.change.status).collect()
}

#[tokio::test]
async fn applying_a_restructure_puts_every_change_on_trial_and_keeping_them_settles_them() {
    let world = world().await;
    let (run_id, _) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally.")), page(Add, "Alerting", Some("Page the on-call."))]).await;
    assert_eq!(statuses(&world).await, [KnowledgeChangeStatus::OnTrial, KnowledgeChangeStatus::OnTrial]);

    world.trials.keep_run(run_id).await.unwrap();

    assert_eq!(statuses(&world).await, [KnowledgeChangeStatus::Kept, KnowledgeChangeStatus::Kept]);
    assert_eq!(world.pages().await.len(), 2, "keeping changes no record");
}

#[tokio::test]
async fn a_change_a_person_decides_alone_is_never_on_trial() {
    let world = world().await;
    let ids = world.propose(vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;

    world.decisions.accept(ids[0]).await.unwrap();

    assert_eq!(statuses(&world).await, [KnowledgeChangeStatus::Accepted]);
}

#[tokio::test]
async fn reverting_a_rewrite_puts_the_page_back_and_keeps_what_it_said_as_a_version() {
    let world = world().await;
    let (_, ids) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;

    let reverted = world.trials.revert(ids[0]).await.unwrap();

    assert_eq!(reverted.iter().map(|change| change.status).collect::<Vec<_>>(), [KnowledgeChangeStatus::Reverted]);
    assert_eq!(world.pages().await[0].2, "Install staging.");
    let kept = world.versions.list(world.setup_id).await.unwrap();
    assert_eq!(kept[0].reason, "Replaced by a revert of a restructure");
}

#[tokio::test]
async fn a_reverted_change_can_be_applied_again() {
    let world = world().await;
    let (_, ids) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;
    world.trials.revert(ids[0]).await.unwrap();

    world.trials.reapply(ids[0]).await.unwrap();

    assert_eq!(world.pages().await[0].2, "Run it locally.");
    assert_eq!(statuses(&world).await, [KnowledgeChangeStatus::OnTrial]);
}

#[tokio::test]
async fn reverting_a_change_takes_the_later_changes_of_the_run_on_the_same_page_with_it() {
    let world = world().await;
    let (_, ids) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally.")), entry(Remove, "Local API", "local", None, None)]).await;
    let listed = world.listed().await;
    let rewrite = listed.settled.iter().find(|settled| settled.change.id == ids[0]).unwrap();
    assert_eq!(rewrite.trial.as_ref().unwrap().also_reverts, [ids[1]], "the list says what goes back with it");

    let reverted = world.trials.revert(ids[0]).await.unwrap();

    assert_eq!(reverted.len(), 2);
    assert_eq!((world.pages().await[0].2.as_str(), world.entries().await.len()), ("Install staging.", 1));
}

#[tokio::test]
async fn reverting_a_new_page_deletes_it_and_applying_it_again_brings_it_back() {
    let world = world().await;
    let (_, ids) = applied_restructure(&world, vec![page(Add, "Alerting", Some("Page the on-call."))]).await;

    world.trials.revert(ids[0]).await.unwrap();
    assert_eq!(world.pages().await.len(), 1);

    world.trials.reapply(ids[0]).await.unwrap();
    assert_eq!(world.pages().await.len(), 2);
}

#[tokio::test]
async fn a_page_edited_after_the_restructure_says_so_and_a_revert_replaces_the_edit() {
    let world = world().await;
    let (_, ids) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;
    world.edit_setup_by_hand().await;
    let listed = world.listed().await;
    assert!(listed.settled[0].trial.as_ref().unwrap().edited_since);

    world.trials.revert(ids[0]).await.unwrap();

    assert_eq!(world.pages().await[0].2, "Install staging.");
}

#[tokio::test]
async fn a_change_whose_record_was_restored_by_hand_afterwards_cannot_be_reverted() {
    let world = world().await;
    let (_, ids) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;
    let first = world.versions.list(world.setup_id).await.unwrap().remove(0);
    world.versions.restore(first.id).await.unwrap();

    let refused = world.trials.revert(ids[0]).await.unwrap_err();

    assert!(matches!(refused, RekallError::Conflict(message) if message.contains("replaced again")));
    assert!(world.listed().await.settled[0].trial.as_ref().unwrap().refusal.is_some());
}

#[tokio::test]
async fn reverting_a_whole_run_puts_every_page_back_and_applying_it_again_redoes_it() {
    let world = world().await;
    let (run_id, _) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally.")), page(Add, "Alerting", Some("Page the on-call."))]).await;

    world.trials.revert_run(run_id).await.unwrap();

    assert_eq!(world.pages().await, [("Setup".to_string(), "General".to_string(), "Install staging.".to_string())]);
    assert_eq!(statuses(&world).await, [KnowledgeChangeStatus::Reverted, KnowledgeChangeStatus::Reverted]);

    world.trials.reapply_run(run_id).await.unwrap();

    assert_eq!(world.pages().await.len(), 2);
    assert_eq!(world.pages().await[0].2, "Run it locally.");
}

#[tokio::test]
async fn a_change_still_waiting_cannot_be_kept_or_reverted() {
    let world = world().await;
    let (_, ids) = world.propose_restructure(vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;

    assert!(matches!(world.trials.keep(ids[0]).await, Err(RekallError::Conflict(_))));
    assert!(matches!(world.trials.revert(ids[0]).await, Err(RekallError::Conflict(_))));
}

#[tokio::test]
async fn the_list_names_the_status_the_run_and_what_a_revert_takes_in_the_words_the_console_reads() {
    let world = world().await;
    let (run_id, ids) = applied_restructure(&world, vec![page(Rewrite, "Setup", Some("Run it locally."))]).await;

    let listed = serde_json::to_value(world.listed().await).unwrap();

    let change = &listed["settled"][0];
    assert_eq!(change["id"], ids[0].to_string());
    assert_eq!((change["status"].as_str(), change["runId"].as_str()), (Some("ON_TRIAL"), Some(run_id.to_string().as_str())));
    assert_eq!(change["trial"], serde_json::json!({ "alsoReverts": [], "editedSince": false, "refusal": null }));
}
