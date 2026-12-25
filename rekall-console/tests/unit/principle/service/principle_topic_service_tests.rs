use rekall_store::principle_topic::{HINT_MAX_CHARACTERS, NAME_MAX_CHARACTERS};

use super::*;
use crate::principle::fixtures::{announced, command, Fixture};
use crate::principle::PrincipleCommand;

fn named(name: &str) -> PrincipleTopicCommand {
    PrincipleTopicCommand { name: Some(name.into()), hint: None }
}

async fn names(fixture: &Fixture) -> Vec<String> {
    fixture.topics.list().await.unwrap().into_iter().map(|topic| topic.name).collect()
}

#[tokio::test]
async fn a_new_topic_goes_last_stored_stripped() {
    let fixture = Fixture::new().await;

    let added = fixture.topics.create(PrincipleTopicCommand { name: Some("  Security ".into()), hint: Some("  ".into()) }).await.unwrap();

    assert_eq!((added.name.as_str(), added.hint), ("Security", None));
    assert_eq!(names(&fixture).await.last().map(String::as_str), Some("Security"));
}

#[tokio::test]
async fn a_blank_name_or_a_text_over_its_cap_is_a_client_mistake() {
    let fixture = Fixture::new().await;
    let long_hint = PrincipleTopicCommand { name: Some("Security".into()), hint: Some("h".repeat(HINT_MAX_CHARACTERS + 1)) };

    for refused in [named(" "), named(&"n".repeat(NAME_MAX_CHARACTERS + 1)), long_hint] {
        assert!(fixture.topics.create(refused).await.unwrap_err().is_illegal_argument());
    }
    assert_eq!(names(&fixture).await.len(), 8);
}

#[tokio::test]
async fn a_name_is_taken_once_whatever_its_case_and_a_change_keeps_what_it_leaves_out() {
    let fixture = Fixture::new().await;
    let errors = fixture.topic("Errors").await;

    let created = fixture.topics.create(named("ERRORS")).await.unwrap_err();
    let renamed = fixture.topics.update(errors.id, named("testing")).await.unwrap_err();
    let recased = fixture.topics.update(errors.id, named("errors")).await.unwrap();

    for failure in [created, renamed] {
        assert!(matches!(failure, RekallError::Conflict(_)), "{failure}");
    }
    assert_eq!((recased.name.as_str(), recased.hint), ("errors", errors.hint));
}

#[tokio::test]
async fn an_order_names_every_topic_exactly_once() {
    let fixture = Fixture::new().await;
    let ids: Vec<Id> = fixture.topics.list().await.unwrap().into_iter().map(|topic| topic.id).collect();
    let mut reversed = ids.clone();
    reversed.reverse();
    let mut twice = ids.clone();
    twice[0] = twice[1];

    let ordered = fixture.topics.reorder(reversed.clone()).await.unwrap();

    assert_eq!(ordered.iter().map(|topic| topic.id).collect::<Vec<_>>(), reversed);
    for refused in [ids[1..].to_vec(), twice] {
        assert!(fixture.topics.reorder(refused).await.unwrap_err().is_illegal_argument());
    }
}

#[tokio::test]
async fn a_topic_that_holds_principles_is_deleted_into_another() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust").await;
    let errors = fixture.topic("Errors").await;
    let testing = fixture.topic("Testing").await;
    let under_errors = PrincipleCommand { topic_id: Some(errors.id), ..command("How to return an error", "") };
    fixture.principles.create_in_set(set.id, under_errors).await.unwrap();

    let held = fixture.topics.delete(errors.id, None).await.unwrap_err();
    let itself = fixture.topics.delete(errors.id, Some(errors.id)).await.unwrap_err();
    fixture.topics.delete(errors.id, Some(testing.id)).await.unwrap();

    assert!(matches!(&held, RekallError::Conflict(message) if message.contains("1 principle")), "{held}");
    assert!(itself.is_illegal_argument(), "{itself}");
    assert_eq!(fixture.sets.list().await.unwrap()[0].principles[0].topic_id, testing.id);
    assert!(!names(&fixture).await.contains(&"Errors".to_string()));
}

#[tokio::test]
async fn the_last_topic_cannot_be_deleted_and_an_unknown_one_is_not_found() {
    let fixture = Fixture::new().await;
    let topics = fixture.topics.list().await.unwrap();
    for topic in &topics[1..] {
        fixture.topics.delete(topic.id, None).await.unwrap();
    }

    let last = fixture.topics.delete(topics[0].id, None).await.unwrap_err();
    let unknown = fixture.topics.delete(Id::random(), None).await.unwrap_err();

    assert!(matches!(last, RekallError::Conflict(_)), "{last}");
    assert!(matches!(unknown, RekallError::NotFound(_)), "{unknown}");
}

#[tokio::test]
async fn every_change_announces_that_the_library_changed() {
    let fixture = Fixture::new().await;
    let mut events = fixture.listen();

    let added = fixture.topics.create(named("Security")).await.unwrap();
    fixture.topics.update(added.id, named("Safety")).await.unwrap();
    fixture.topics.update(added.id, named("Safety")).await.unwrap();
    fixture.topics.delete(added.id, None).await.unwrap();

    assert_eq!(announced(&mut events), [None, None, None]);
}
