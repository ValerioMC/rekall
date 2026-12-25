use rekall_store::principle_set::{DESCRIPTION_MAX_CHARACTERS, NAME_MAX_CHARACTERS};

use super::*;
use crate::principle::fixtures::{announced, set_command, Fixture};

#[tokio::test]
async fn a_set_is_stored_stripped_and_a_blank_description_as_none() {
    let fixture = Fixture::new().await;

    let set = fixture.sets.create(PrincipleSetCommand { name: Some("  Rust application ".into()), description: Some("  ".into()) }).await.unwrap();

    assert_eq!((set.name.as_str(), set.description), ("Rust application", None));
}

#[tokio::test]
async fn a_blank_name_or_a_text_over_its_cap_is_a_client_mistake() {
    let fixture = Fixture::new().await;
    let long_name = "n".repeat(NAME_MAX_CHARACTERS + 1);
    let long_description = PrincipleSetCommand { name: Some("Rust".into()), description: Some("d".repeat(DESCRIPTION_MAX_CHARACTERS + 1)) };

    for refused in [set_command("  "), set_command(&long_name), long_description] {
        assert!(fixture.sets.create(refused).await.unwrap_err().is_illegal_argument());
    }
    assert!(fixture.sets.list().await.unwrap().is_empty());
}

#[tokio::test]
async fn a_name_already_used_is_refused_whatever_its_case_and_is_named() {
    let fixture = Fixture::new().await;
    fixture.set("Rust application").await;
    let other = fixture.set("Vue console").await;

    let created = fixture.sets.create(set_command("RUST APPLICATION")).await.unwrap_err();
    let renamed = fixture.sets.update(other.id, set_command("rust application")).await.unwrap_err();

    for failure in [created, renamed] {
        assert!(failure.to_string().contains("'Rust application'"), "{failure}");
        assert!(matches!(failure, RekallError::Conflict(_)), "{failure}");
    }
}

#[tokio::test]
async fn a_change_keeps_what_it_leaves_out_and_may_recase_its_own_name() {
    let fixture = Fixture::new().await;
    let set = fixture.sets.create(PrincipleSetCommand { name: Some("rust".into()), description: Some("Services.".into()) }).await.unwrap();

    let renamed = fixture.sets.update(set.id, set_command("Rust")).await.unwrap();

    assert_eq!((renamed.name.as_str(), renamed.description.as_deref()), ("Rust", Some("Services.")));
}

#[tokio::test]
async fn the_library_lists_sets_by_name_whatever_order_they_were_created_in() {
    let fixture = Fixture::new().await;
    fixture.set("Vue console").await;
    fixture.set("rust application").await;

    let library = fixture.sets.list().await.unwrap();

    let names: Vec<&str> = library.iter().map(|set| set.name.as_str()).collect();
    assert_eq!(names, ["rust application", "Vue console"]);
}

#[tokio::test]
async fn the_library_says_which_projects_use_a_set_and_each_principle() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let modules = fixture.shared(set.id, "How to divide modules").await;
    fixture.shared(set.id, "How to define a method").await;
    fixture.choose(fixture.orion, &[], &[modules.id]).await;
    fixture.choose(fixture.vega, &[set.id], &[]).await;

    let library = fixture.sets.list().await.unwrap();

    let vega = PrincipleUseView { project_id: fixture.vega, project_title: "Vega".into(), adopts_set: true };
    let orion = PrincipleUseView { project_id: fixture.orion, project_title: "Orion".into(), adopts_set: false };
    assert_eq!(library[0].used_by, [vega.clone(), orion.clone()]);
    assert_eq!(library[0].principles[0].used_by, [vega.clone(), orion]);
    assert_eq!(library[0].principles[1].used_by, [vega]);
}

#[tokio::test]
async fn deleting_a_set_in_use_takes_it_from_the_projects() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    fixture.shared(set.id, "How to divide modules").await;
    fixture.choose(fixture.vega, &[set.id], &[]).await;

    fixture.sets.delete(set.id).await.unwrap();

    assert!(fixture.sets.list().await.unwrap().is_empty());
    assert!(fixture.adoption.of_project(fixture.vega).await.unwrap().groups.is_empty());
}

#[tokio::test]
async fn an_unknown_set_is_not_found() {
    let fixture = Fixture::new().await;

    assert!(matches!(fixture.sets.update(Id::random(), set_command("Rust")).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.sets.delete(Id::random()).await.unwrap_err(), RekallError::NotFound(_)));
}

#[tokio::test]
async fn every_write_announces_that_the_library_changed() {
    let fixture = Fixture::new().await;
    let mut events = fixture.listen();

    let set = fixture.set("Rust").await;
    fixture.sets.update(set.id, set_command("Rust application")).await.unwrap();
    fixture.sets.update(set.id, set_command("Rust application")).await.unwrap();
    fixture.sets.delete(set.id).await.unwrap();

    assert_eq!(announced(&mut events), [None, None, None], "a change that changes nothing says nothing");
}
