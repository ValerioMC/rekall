use rekall_kernel::RekallError;

use super::*;
use crate::principle::fixtures::{announced, own, shared, World};
use crate::ProjectRef;

#[tokio::test]
async fn a_first_principle_creates_its_set() {
    let world = World::new().await;

    let written = world.write(shared("Rust application", "  How to define a method ", "Refuse early.")).await;

    let home = PrincipleWrittenHome::Set { name: "Rust application".into(), created: true };
    assert_eq!(written, PrincipleWritten { title: "How to define a method".into(), home, replaced: false, body_characters: 13 });
    let set = world.library.set("Rust application").await.unwrap();
    assert_eq!(set.description.as_deref(), Some("How services are written."));
}

#[tokio::test]
async fn a_set_is_reused_whatever_the_casing_and_keeps_its_description() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to define a method", "Refuse early.")).await;
    let mut second = shared("rust APPLICATION", "How to log", "With fields.");
    second.home = PrincipleHome::Set { name: "rust APPLICATION".into(), description: Some("Another.".into()) };

    let written = world.write(second).await;

    assert_eq!(written.home, PrincipleWrittenHome::Set { name: "Rust application".into(), created: false });
    let sets = world.library.sets().await.unwrap();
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
    let set = world.library.set("Rust application").await.unwrap();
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
    let set = world.library.set("Rust application").await.unwrap();
    assert_eq!(set.principles.len(), 1);
    assert_eq!(set.principles[0].body_markdown, "One job.");
}

#[tokio::test]
async fn replace_with_no_principle_of_that_title_adds_it() {
    let world = World::new().await;
    let draft = PrincipleDraft { replace: true, ..shared("Rust application", "How to log", "With fields.") };

    let written = world.write(draft).await;

    assert!(!written.replaced);
    assert_eq!(world.library.set("Rust application").await.unwrap().principles.len(), 1);
}

#[tokio::test]
async fn a_projects_own_principle_belongs_to_that_project_alone() {
    let world = World::new().await;

    let written = world.write(own("vega", "How to name a channel", "By its source.")).await;

    assert_eq!(written.home, PrincipleWrittenHome::Project { anchor: "project:vega".into() });
    let groups = world.library.applying_to(&ProjectRef::bare("vega")).await.unwrap();
    assert_eq!(groups[0].principles[0].title, "How to name a channel");
    assert!(world.library.sets().await.unwrap().is_empty());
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

    assert!(world.library.sets().await.unwrap().is_empty());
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
