use rekall_store::principle::{BODY_MAX_CHARACTERS, TITLE_MAX_CHARACTERS};

use super::*;
use crate::principle::fixtures::{announced, command, Fixture};

#[tokio::test]
async fn a_blank_title_or_a_text_over_its_cap_is_a_client_mistake() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let long_title = "t".repeat(TITLE_MAX_CHARACTERS + 1);
    let long_body = "b".repeat(BODY_MAX_CHARACTERS + 1);

    for refused in [fixture.draft("  ", "body"), fixture.draft(&long_title, "body"), fixture.draft("Modules", &long_body)] {
        assert!(fixture.principles.create_in_set(set.id, refused).await.unwrap_err().is_illegal_argument());
    }
}

#[tokio::test]
async fn a_title_is_taken_once_per_owner_whatever_its_case() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust application").await;
    let vue = fixture.set("Vue console").await;
    fixture.shared(rust.id, "How to divide modules").await;
    let methods = fixture.shared(rust.id, "How to define a method").await;
    fixture.own(fixture.vega, "How to name a channel").await;

    let in_set = fixture.principles.create_in_set(rust.id, fixture.draft("HOW TO DIVIDE MODULES", "")).await.unwrap_err();
    let renamed = fixture.principles.update(methods.id, command("how to divide modules", "")).await.unwrap_err();
    let in_project = fixture.principles.create_in_project(fixture.vega, fixture.draft("how to name a channel", "")).await.unwrap_err();

    for failure in [&in_set, &renamed] {
        assert!(matches!(failure, RekallError::Conflict(_)) && failure.to_string().contains("'How to divide modules'"), "{failure}");
    }
    assert!(matches!(in_project, RekallError::Conflict(_)), "{in_project}");
    fixture.shared(vue.id, "How to divide modules").await;
    fixture.own(fixture.orion, "How to name a channel").await;
    fixture.own(fixture.vega, "How to divide modules").await;
}

#[tokio::test]
async fn a_change_keeps_what_it_leaves_out() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let modules = fixture.shared(set.id, "How to divide modules").await;

    let rewritten = fixture.principles.update(modules.id, PrincipleCommand { body_markdown: Some("One per domain.".into()), ..Default::default() }).await.unwrap();

    assert_eq!((rewritten.title.as_str(), rewritten.body_markdown.as_str()), ("How to divide modules", "One per domain."));
}

#[tokio::test]
async fn an_unknown_set_project_or_principle_is_not_found() {
    let fixture = Fixture::new().await;

    assert!(matches!(fixture.principles.create_in_set(Id::random(), fixture.draft("Modules", "")).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.principles.create_in_project(Id::random(), fixture.draft("Modules", "")).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.principles.update(Id::random(), command("Modules", "")).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.principles.delete(Id::random()).await.unwrap_err(), RekallError::NotFound(_)));
}

#[tokio::test]
async fn a_write_names_the_project_only_for_its_own_principles() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let mut events = fixture.listen();

    let shared = fixture.shared(set.id, "How to divide modules").await;
    let own = fixture.own(fixture.vega, "How to name a channel").await;
    fixture.principles.delete(shared.id).await.unwrap();
    fixture.principles.delete(own.id).await.unwrap();

    assert_eq!(announced(&mut events), [None, Some(fixture.vega), None, Some(fixture.vega)]);
}

#[tokio::test]
async fn a_principle_is_not_created_without_a_topic() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust").await;

    let shared = fixture.principles.create_in_set(set.id, command("Modules", "")).await.unwrap_err();
    let own = fixture.principles.create_in_project(fixture.vega, command("Modules", "")).await.unwrap_err();

    assert!(shared.is_illegal_argument() && own.is_illegal_argument(), "{shared} {own}");
}

fn filed(topic_id: Option<Id>, set_id: Option<Id>) -> PrincipleCommand {
    PrincipleCommand { topic_id, set_id, ..Default::default() }
}

#[tokio::test]
async fn a_principle_is_written_under_the_topic_named_and_refiled_keeping_the_rest() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust").await;
    let errors = fixture.topic("Errors").await;
    let testing = fixture.topic("Testing").await;
    let named = PrincipleCommand { topic_id: Some(errors.id), ..command("How to return an error", "As a value.") };

    let written = fixture.principles.create_in_set(set.id, named).await.unwrap();
    let refiled = fixture.principles.update(written.id, filed(Some(testing.id), None)).await.unwrap();
    let unknown = fixture.principles.update(written.id, filed(Some(Id::random()), None)).await.unwrap_err();

    assert_eq!(written.topic_id, errors.id);
    assert_eq!((refiled.topic_id, refiled.body_markdown.as_str()), (testing.id, "As a value."));
    assert!(matches!(unknown, RekallError::NotFound(_)), "{unknown}");
}

#[tokio::test]
async fn a_move_to_a_set_that_holds_the_title_is_refused_and_nothing_moves() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let java = fixture.set("Java").await;
    let modules = fixture.shared(rust.id, "How to divide modules").await;
    fixture.shared(java.id, "how to divide MODULES").await;

    let refused = fixture.principles.update(modules.id, filed(None, Some(java.id))).await.unwrap_err();

    assert!(matches!(refused, RekallError::Conflict(_)), "{refused}");
    assert_eq!(fixture.sets.list().await.unwrap().iter().find(|set| set.id == rust.id).unwrap().principles.len(), 1);
}

#[tokio::test]
async fn an_own_principle_moved_into_the_library_still_reaches_its_project() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let java = fixture.set("Java").await;
    fixture.choose(fixture.orion, &[java.id], &[]).await;
    let own = fixture.own(fixture.vega, "How to name a channel").await;
    let taken_whole = fixture.own(fixture.orion, "How to name a queue").await;
    let mut events = fixture.listen();

    let moved = fixture.principles.update(own.id, filed(None, Some(rust.id))).await.unwrap();
    fixture.principles.update(taken_whole.id, filed(None, Some(java.id))).await.unwrap();

    assert_eq!((moved.set_id, moved.project_id), (Some(rust.id), None));
    assert_eq!(fixture.adoption.of_project(fixture.vega).await.unwrap().principle_ids, [own.id]);
    assert!(fixture.adoption.of_project(fixture.orion).await.unwrap().principle_ids.is_empty());
    assert_eq!(announced(&mut events), [None, None]);
}
