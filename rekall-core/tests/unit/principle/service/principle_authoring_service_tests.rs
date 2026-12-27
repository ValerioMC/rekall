use rekall_kernel::RekallError;

use super::*;
use crate::principle::fixtures::{announced, in_framework, own, shared, World};
use crate::ProjectRef;

#[tokio::test]
async fn a_first_principle_creates_its_set() {
    let world = World::new().await;

    let written = world.write(shared("Rust application", "  How to define a method ", "Refuse early.")).await;

    let home = a_language("Rust application", true);
    let expected = PrincipleWritten { title: "How to define a method".into(), topic: "Errors".into(), home, replaced: false, body_characters: 13 };
    assert_eq!(written, expected);
    let set = world.library.set("Rust application", None).await.unwrap();
    assert_eq!(set.description.as_deref(), Some("How services are written."));
}

#[tokio::test]
async fn a_set_is_reused_whatever_the_casing_and_keeps_its_description() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to define a method", "Refuse early.")).await;
    let mut second = shared("rust APPLICATION", "How to log", "With fields.");
    second.home = PrincipleHome::Set { language: "rust APPLICATION".into(), framework: None, description: Some("Another.".into()) };

    let written = world.write(second).await;

    assert_eq!(written.home, a_language("Rust application", false));
    let sets = world.languages().await;
    assert_eq!(sets.len(), 1);
    assert_eq!(sets[0].description.as_deref(), Some("How services are written."));
    assert_eq!(sets[0].principles.len(), 2);
}

#[tokio::test]
async fn a_taken_title_is_refused_and_nothing_changes() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to define a method", "Refuse early.")).await;

    let refused = world.authoring.write(shared("Rust application", "how to define A method", "Something else.")).await;

    assert!(matches!(refused, Err(RekallError::Conflict(message)) if message.contains("How to define a method")));
    let set = world.library.set("Rust application", None).await.unwrap();
    assert_eq!(set.principles.len(), 1);
    assert_eq!(set.principles[0].body_markdown, "Refuse early.");
}

#[tokio::test]
async fn replace_rewrites_the_text_and_keeps_the_stored_title() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to define a method", "Refuse early.")).await;
    let draft = PrincipleDraft { replace: true, ..shared("Rust application", "how to define a method", "One job.") };

    let written = world.write(draft).await;

    assert_eq!((written.title.as_str(), written.replaced), ("How to define a method", true));
    let set = world.library.set("Rust application", None).await.unwrap();
    assert_eq!(set.principles.len(), 1);
    assert_eq!(set.principles[0].body_markdown, "One job.");
}

#[tokio::test]
async fn replace_with_no_principle_of_that_title_adds_it() {
    let world = World::new().await;
    let draft = PrincipleDraft { replace: true, ..shared("Rust application", "How to log", "With fields.") };

    let written = world.write(draft).await;

    assert!(!written.replaced);
    assert_eq!(world.library.set("Rust application", None).await.unwrap().principles.len(), 1);
}

#[tokio::test]
async fn a_projects_own_principle_belongs_to_that_project_alone() {
    let world = World::new().await;

    let written = world.write(own("vega", "How to name a channel", "By its source.")).await;

    assert_eq!(written.home, PrincipleWrittenHome::Project { anchor: "project:vega".into() });
    let groups = world.library.applying_to(&ProjectRef::bare("vega")).await.unwrap();
    assert_eq!(groups[0].principles[0].title, "How to name a channel");
    assert!(world.languages().await.is_empty());
}

#[tokio::test]
async fn an_unknown_project_is_refused() {
    let world = World::new().await;

    let refused = world.authoring.write(own("orion", "How to log", "With fields.")).await;

    assert!(matches!(refused, Err(RekallError::UnknownAnchor(_))));
}

#[tokio::test]
async fn a_blank_or_too_long_text_is_refused_and_leaves_no_set_behind() {
    let world = World::new().await;
    let refused = [
        shared("  ", "How to log", "With fields."),
        shared("Rust application", "  ", "With fields."),
        shared("Rust application", "How to log", "  "),
        shared("Rust application", &"t".repeat(201), "With fields."),
        shared("Rust application", "How to log", &"b".repeat(20_001)),
    ];

    for draft in refused {
        assert!(matches!(world.authoring.write(draft).await, Err(RekallError::IllegalArgument(_))));
    }

    assert!(world.languages().await.is_empty());
}

#[tokio::test]
async fn only_a_change_is_announced_and_names_the_project_it_belongs_to() {
    let world = World::new().await;
    let mut feed = world.events();

    world.write(shared("Rust application", "How to log", "With fields.")).await;
    world.write(PrincipleDraft { replace: true, ..shared("Rust application", "How to log", "With fields.") }).await;
    world.write(own("vega", "How to name a channel", "By its source.")).await;

    assert_eq!(announced(&mut feed), [None, Some(world.vega)]);
}

#[tokio::test]
async fn a_language_and_its_framework_are_created_in_one_write_and_the_framework_takes_the_description() {
    let world = World::new().await;

    let written = world.write(in_framework("Rust", "Tauri", "How a command answers", "Readably.")).await;

    assert_eq!(written.home, a_framework("Rust", "Tauri", true, true));
    assert_eq!(world.library.set("Rust", None).await.unwrap().description, None);
    let tauri = world.library.set("Rust", Some("Tauri")).await.unwrap();
    assert_eq!(tauri.description.as_deref(), Some("How windows are written."));
    assert_eq!(tauri.principles.len(), 1);
}

#[tokio::test]
async fn two_languages_may_each_have_a_framework_of_the_same_name() {
    let world = World::new().await;
    world.write(in_framework("Rust", "REST interface", "How a route is named", "After the record.")).await;

    let java = world.write(in_framework("Java", "REST interface", "How a route is named", "After the resource.")).await;
    let again = world.write(in_framework("rust", "rest INTERFACE", "How an error answers", "With a status.")).await;

    assert_eq!(java.home, a_framework("Java", "REST interface", true, true));
    assert_eq!(again.home, a_framework("Rust", "REST interface", false, false));
    assert_eq!(world.library.set("Java", Some("REST interface")).await.unwrap().principles.len(), 1);
}

#[tokio::test]
async fn an_unknown_topic_lists_the_topics_and_writes_nothing() {
    let world = World::new().await;
    let draft = PrincipleDraft { topic: "Colours".into(), ..in_framework("Rust", "Tauri", "How to log", "With fields.") };

    let refused = world.authoring.write(draft).await;

    let listed = matches!(&refused, Err(RekallError::IllegalArgument(message)) if message.contains("- Modules") && message.contains("- Other"));
    assert!(listed, "{refused:?}");
    assert!(world.languages().await.is_empty());
}

#[tokio::test]
async fn replace_moves_the_principle_to_the_drafts_topic() {
    let world = World::new().await;
    world.write(shared("Rust", "How to log", "With fields.")).await;
    let draft = PrincipleDraft { topic: " readability ".into(), replace: true, ..shared("Rust", "How to log", "With fields.") };

    let written = world.write(draft).await;

    assert_eq!(written.topic, "Readability");
    assert_eq!(world.library.set("Rust", None).await.unwrap().principles[0].topic, "Readability");
}

fn a_language(language: &str, new_language: bool) -> PrincipleWrittenHome {
    PrincipleWrittenHome::Set { language: language.into(), framework: None, new_language, new_framework: false }
}

fn a_framework(language: &str, framework: &str, new_language: bool, new_framework: bool) -> PrincipleWrittenHome {
    PrincipleWrittenHome::Set { language: language.into(), framework: Some(framework.into()), new_language, new_framework }
}

#[tokio::test]
async fn a_rule_for_any_language_goes_under_general_whatever_the_casing() {
    let world = World::new().await;

    let written = world.write(shared(" GENERAL ", "Handle the refusals first", "Early.")).await;

    assert_eq!(written.home, PrincipleWrittenHome::General);
    let general = world.library.set("General", None).await.unwrap();
    assert_eq!(general.principles[0].title, "Handle the refusals first");
    assert_eq!(general.description.as_deref(), Some("Principles for any application, whatever its language."));
}

#[tokio::test]
async fn a_framework_under_general_is_refused_and_nothing_is_written() {
    let world = World::new().await;

    let refused = world.authoring.write(in_framework("general", "Tauri", "How to log", "With fields.")).await;

    assert!(matches!(&refused, Err(RekallError::IllegalArgument(message)) if message.contains("Leave out `framework`")), "{refused:?}");
    assert_eq!(world.library.sets().await.unwrap().len(), 1);
}

#[tokio::test]
async fn a_set_a_session_creates_is_recognised_by_what_its_name_is_known_for() {
    let world = World::new().await;

    world.write(in_framework("Rust", "Axum", "Thin handlers", "Text.")).await;
    world.write(shared("Fortran", "Name it", "Text.")).await;

    let sets = rekall_store::repository::principle_set::list_oldest_first(world.db()).await.unwrap();
    let recognised = |name: &str| sets.iter().find(|set| set.name == name).map(|set| (set.file_patterns.clone(), set.package_names.clone())).unwrap();
    assert_eq!(recognised("Rust"), (Some("*.rs".to_string()), None));
    assert_eq!(recognised("Axum"), (None, Some("axum".to_string())));
    assert_eq!(recognised("Fortran"), (None, None));
}
