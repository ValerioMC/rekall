use rekall_kernel::RekallError;

use crate::principle::fixtures::{in_framework, own, shared, World};
use crate::ProjectRef;

#[tokio::test]
async fn sets_come_by_name_and_their_principles_oldest_first_each_with_its_topic() {
    let world = World::new().await;
    world.write(shared("Web application", "How to name a route", "After the record.")).await;
    world.write(shared("Rust application", "How to divide modules", "By domain.")).await;
    world.write(shared("Rust application", "How to define a method", "Refuse early.")).await;

    let sets = world.languages().await;

    let names: Vec<&str> = sets.iter().map(|set| set.name.as_str()).collect();
    let titles: Vec<&str> = sets[0].principles.iter().map(|principle| principle.title.as_str()).collect();
    assert_eq!(names, ["Rust application", "Web application"]);
    assert_eq!(titles, ["How to divide modules", "How to define a method"]);
    assert_eq!(sets[0].principles[0].topic, "Errors");
}

#[tokio::test]
async fn a_set_is_found_by_its_name_ignoring_case() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to log", "With fields.")).await;

    let set = world.library.set(" rust application ", None).await.unwrap();

    assert_eq!(set.name, "Rust application");
}

#[tokio::test]
async fn an_unknown_set_names_the_ones_there_are() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to log", "With fields.")).await;

    let refused = world.library.set("Java", None).await;

    assert!(matches!(refused, Err(RekallError::UnknownAnchor(message)) if message.contains("Rust application")));
}

#[tokio::test]
async fn what_applies_to_a_project_is_read_by_its_anchor() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to log", "With fields.")).await;
    world.write(own("vega", "How to name a channel", "By its source.")).await;

    let groups = world.library.applying_to(&ProjectRef::bare("vega")).await.unwrap();

    let titles: Vec<&str> = groups.iter().flat_map(|group| &group.principles).map(|principle| principle.title.as_str()).collect();
    assert_eq!(titles, ["How to name a channel"]);
}

#[tokio::test]
async fn the_topics_come_in_their_order_with_their_hints() {
    let world = World::new().await;

    let topics = world.library.topics().await.unwrap();

    let names: Vec<&str> = topics.iter().map(|topic| topic.name.as_str()).collect();
    assert_eq!(names, ["Modules", "Types", "Methods", "Interfaces", "Errors", "Readability", "Testing", "Other"]);
    assert!(topics[0].hint.is_some());
}

#[tokio::test]
async fn a_framework_follows_its_language_and_is_found_inside_it() {
    let world = World::new().await;
    world.write(shared("TypeScript", "How to type a prop", "Narrowly.")).await;
    world.write(in_framework("Rust", "Tauri", "How a command answers", "Readably.")).await;

    let sets = world.languages().await;
    let tauri = world.library.set("rust", Some(" tauri ")).await.unwrap();

    let names: Vec<(&str, Option<&str>)> = sets.iter().map(|set| (set.name.as_str(), set.language.as_deref())).collect();
    assert_eq!(names, [("Rust", None), ("Tauri", Some("Rust")), ("TypeScript", None)]);
    assert_eq!((tauri.name.as_str(), tauri.language.as_deref()), ("Tauri", Some("Rust")));
}

#[tokio::test]
async fn an_unknown_framework_names_the_ones_its_language_has() {
    let world = World::new().await;
    world.write(in_framework("Rust", "Tauri", "How a command answers", "Readably.")).await;

    let framework = world.library.set("Rust", Some("Axum")).await;
    let language = world.library.set("Tauri", None).await;

    assert!(matches!(framework, Err(RekallError::UnknownAnchor(message)) if message.contains("Its frameworks are: Tauri")));
    assert!(matches!(language, Err(RekallError::UnknownAnchor(message)) if message.contains("Besides General, the languages are: Rust.")));
}

#[tokio::test]
async fn general_is_listed_first_even_while_it_is_empty() {
    let world = World::new().await;
    world.write(shared("Ada", "How to name a package", "After its subject.")).await;

    let sets = world.library.sets().await.unwrap();

    let names: Vec<(&str, usize)> = sets.iter().map(|set| (set.name.as_str(), set.principles.len())).collect();
    assert_eq!(names, [("General", 0), ("Ada", 1)]);
}

#[tokio::test]
async fn a_framework_of_general_is_not_looked_for() {
    let world = World::new().await;

    let framework = world.library.set("General", Some("Tauri")).await;
    let language = world.library.set("Java", None).await;

    assert!(matches!(framework, Err(RekallError::UnknownAnchor(message)) if message.contains("General holds no frameworks")));
    assert!(matches!(language, Err(RekallError::UnknownAnchor(message)) if message.contains("no languages yet, only General")));
}
