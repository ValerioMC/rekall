use rekall_kernel::RekallError;

use crate::principle::fixtures::{own, shared, World};
use crate::ProjectRef;

#[tokio::test]
async fn sets_come_by_name_and_their_principles_oldest_first_each_with_its_topic() {
    let world = World::new().await;
    world.write(shared("Web application", "How to name a route", "After the record.")).await;
    world.write(shared("Rust application", "How to divide modules", "By domain.")).await;
    world.write(shared("Rust application", "How to define a method", "Refuse early.")).await;

    let sets = world.library.sets().await.unwrap();

    let names: Vec<&str> = sets.iter().map(|set| set.name.as_str()).collect();
    let titles: Vec<&str> = sets[0].principles.iter().map(|principle| principle.title.as_str()).collect();
    assert_eq!(names, ["Rust application", "Web application"]);
    assert_eq!(titles, ["How to divide modules", "How to define a method"]);
    assert_eq!(sets[0].principles[0].topic, "Other");
}

#[tokio::test]
async fn a_set_is_found_by_its_name_ignoring_case() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to log", "With fields.")).await;

    let set = world.library.set(" rust application ").await.unwrap();

    assert_eq!(set.name, "Rust application");
}

#[tokio::test]
async fn an_unknown_set_names_the_ones_there_are() {
    let world = World::new().await;
    world.write(shared("Rust application", "How to log", "With fields.")).await;

    let refused = world.library.set("Java").await;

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
