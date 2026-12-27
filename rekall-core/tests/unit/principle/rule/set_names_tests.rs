use super::*;
use crate::principle::PrincipleOrigin;

fn set(name: &str, language: Option<&str>) -> NamedSet {
    NamedSet { id: Id::random(), name: name.into(), language: language.map(str::to_string) }
}

fn names(written: &[&str]) -> Vec<String> {
    written.iter().map(|name| name.to_string()).collect()
}

fn followed() -> Vec<NamedSet> {
    vec![set("Rust", None), set("Axum", Some("Rust")), set("Vitest", Some("TypeScript")), set("Vitest", Some("JavaScript"))]
}

#[test]
fn a_name_is_matched_whole_and_ignoring_case() {
    let followed = followed();

    let ids = sets_named(&followed, &names(&["rust", " RUST/axum "])).unwrap();

    assert_eq!(ids, [followed[0].id, followed[1].id]);
}

#[test]
fn a_framework_written_alone_is_accepted_when_only_one_set_has_its_name() {
    let followed = followed();

    assert_eq!(sets_named(&followed, &names(&["Axum"])).unwrap(), [followed[1].id]);
}

#[test]
fn a_framework_two_languages_share_is_refused_with_the_names_to_choose_from() {
    let refused = sets_named(&followed(), &names(&["Vitest"])).unwrap_err();

    assert!(refused.to_string().contains("TypeScript/Vitest, JavaScript/Vitest"), "{refused}");
}

#[test]
fn general_is_accepted_and_names_nothing() {
    assert_eq!(sets_named(&followed(), &names(&["general"])).unwrap(), []);
}

#[test]
fn a_name_given_twice_counts_once() {
    let followed = followed();

    assert_eq!(sets_named(&followed, &names(&["Axum", "Rust/Axum"])).unwrap(), [followed[1].id]);
}

#[test]
fn an_unknown_name_is_refused_as_the_callers_mistake() {
    let refused = sets_named(&followed(), &names(&["Rust/Vue"])).unwrap_err();

    assert!(matches!(refused, RekallError::IllegalArgument(_)));
    assert!(refused.to_string().contains("'Rust/Vue'"), "{refused}");
    assert!(refused.to_string().contains("Rust, Rust/Axum"), "{refused}");
}

#[test]
fn general_and_the_projects_own_principles_are_not_names_to_choose_from() {
    let general = PrincipleOrigin::Set { id: Id::random(), name: GENERAL_NAME.into(), language: None, general: true, adopted: true };
    let rust = PrincipleOrigin::Set { id: Id::random(), name: "Rust".into(), language: None, general: false, adopted: true };
    let groups: Vec<PrincipleGroupView> =
        [general, rust, PrincipleOrigin::Project].into_iter().map(|origin| PrincipleGroupView { origin, principles: Vec::new() }).collect();

    let labels: Vec<String> = followed_sets(&groups).iter().map(NamedSet::label).collect();

    assert_eq!(labels, ["Rust"]);
}
