use rekall_store::principle::{BODY_MAX_CHARACTERS, TITLE_MAX_CHARACTERS};

use super::*;
use crate::principle::fixtures::{announced, command, Fixture};

#[tokio::test]
async fn a_blank_title_or_a_text_over_its_cap_is_a_client_mistake() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let long_title = "t".repeat(TITLE_MAX_CHARACTERS + 1);
    let long_body = "b".repeat(BODY_MAX_CHARACTERS + 1);

    for refused in [command("  ", "body"), command(&long_title, "body"), command("Modules", &long_body)] {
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

    let in_set = fixture.principles.create_in_set(rust.id, command("HOW TO DIVIDE MODULES", "")).await.unwrap_err();
    let renamed = fixture.principles.update(methods.id, command("how to divide modules", "")).await.unwrap_err();
    let in_project = fixture.principles.create_in_project(fixture.vega, command("how to name a channel", "")).await.unwrap_err();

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

    let rewritten = fixture.principles.update(modules.id, PrincipleCommand { title: None, body_markdown: Some("One per domain.".into()) }).await.unwrap();

    assert_eq!((rewritten.title.as_str(), rewritten.body_markdown.as_str()), ("How to divide modules", "One per domain."));
}

#[tokio::test]
async fn an_unknown_set_project_or_principle_is_not_found() {
    let fixture = Fixture::new().await;

    assert!(matches!(fixture.principles.create_in_set(Id::random(), command("Modules", "")).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.principles.create_in_project(Id::random(), command("Modules", "")).await.unwrap_err(), RekallError::NotFound(_)));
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
