use rekall_core::principle::PrincipleOrigin;

use super::*;
use crate::principle::fixtures::{announced, Fixture};

fn choice(set_ids: &[Id], principle_ids: &[Id]) -> PrincipleChoiceCommand {
    PrincipleChoiceCommand { set_ids: set_ids.to_vec(), principle_ids: principle_ids.to_vec(), ..Default::default() }
}

#[tokio::test]
async fn a_choice_comes_back_with_what_applies_and_its_length() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let modules = fixture.shared(set.id, "How to divide modules").await;
    let own = fixture.own(fixture.vega, "How to name a channel").await;

    let view = fixture.adoption.replace(fixture.vega, choice(&[], &[modules.id])).await.unwrap();

    assert_eq!((view.set_ids.clone(), view.principle_ids.clone()), (vec![], vec![modules.id]));
    let origins: Vec<&PrincipleOrigin> = view.groups.iter().map(|group| &group.origin).collect();
    assert_eq!(origins, [&PrincipleOrigin::Set { id: set.id, name: "Rust application".into(), language: None, general: false, adopted: false }, &PrincipleOrigin::Project]);
    assert_eq!(view.total_characters, modules.body_markdown.len() + own.body_markdown.len());
    assert_eq!(fixture.adoption.of_project(fixture.vega).await.unwrap(), view);
}

#[tokio::test]
async fn a_pick_from_an_adopted_set_is_dropped() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let modules = fixture.shared(set.id, "How to divide modules").await;

    let view = fixture.adoption.replace(fixture.vega, choice(&[set.id], &[modules.id])).await.unwrap();

    assert_eq!((view.set_ids, view.principle_ids), (vec![set.id], vec![]));
}

#[tokio::test]
async fn a_projects_own_principle_cannot_be_picked_and_nothing_changes() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    fixture.choose(fixture.orion, &[set.id], &[]).await;
    let own = fixture.own(fixture.vega, "How to name a channel").await;

    let failure = fixture.adoption.replace(fixture.orion, choice(&[], &[own.id])).await.unwrap_err();

    assert!(failure.is_illegal_argument(), "{failure}");
    assert_eq!(fixture.adoption.of_project(fixture.orion).await.unwrap().set_ids, [set.id]);
}

#[tokio::test]
async fn an_unknown_project_set_or_principle_is_not_found() {
    let fixture = Fixture::new().await;

    assert!(matches!(fixture.adoption.of_project(Id::random()).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.adoption.replace(Id::random(), choice(&[], &[])).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.adoption.replace(fixture.vega, choice(&[Id::random()], &[])).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.adoption.replace(fixture.vega, choice(&[], &[Id::random()])).await.unwrap_err(), RekallError::NotFound(_)));
}

#[tokio::test]
async fn a_new_choice_announces_its_project() {
    let fixture = Fixture::new().await;
    let mut events = fixture.listen();

    fixture.choose(fixture.vega, &[], &[]).await;

    assert_eq!(announced(&mut events), [Some(fixture.vega)]);
}

fn leaving_out(set_ids: &[Id], left_out_ids: &[Id]) -> PrincipleChoiceCommand {
    PrincipleChoiceCommand { set_ids: set_ids.to_vec(), left_out_ids: left_out_ids.to_vec(), ..Default::default() }
}

#[tokio::test]
async fn a_principle_left_out_is_kept_only_while_its_set_is_taken_whole() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust").await;
    let modules = fixture.shared(set.id, "How to divide modules").await;

    let whole = fixture.adoption.replace(fixture.vega, leaving_out(&[set.id], &[modules.id])).await.unwrap();
    let not_taken = fixture.adoption.replace(fixture.vega, leaving_out(&[], &[modules.id])).await.unwrap();

    assert_eq!((whole.left_out_ids, whole.groups.len()), (vec![modules.id], 0));
    assert!(not_taken.left_out_ids.is_empty());
}

#[tokio::test]
async fn an_own_or_unknown_principle_cannot_be_left_out() {
    let fixture = Fixture::new().await;
    let own = fixture.own(fixture.vega, "How to name a channel").await;

    let refused = fixture.adoption.replace(fixture.vega, leaving_out(&[], &[own.id])).await.unwrap_err();
    let unknown = fixture.adoption.replace(fixture.vega, leaving_out(&[], &[Id::random()])).await.unwrap_err();

    assert!(refused.is_illegal_argument(), "{refused}");
    assert!(matches!(unknown, RekallError::NotFound(_)), "{unknown}");
}

#[tokio::test]
async fn general_is_adopted_like_any_level_and_one_of_its_principles_left_out() {
    let fixture = Fixture::new().await;
    let general = fixture.general().await;
    let kept = fixture.shared(general.id, "Handle the refusals first").await;
    let dropped = fixture.shared(general.id, "Write no comments").await;

    let view = fixture.adoption.replace(fixture.vega, leaving_out(&[general.id], &[dropped.id])).await.unwrap();

    assert_eq!((view.set_ids, view.left_out_ids), (vec![general.id], vec![dropped.id]));
    assert_eq!(view.groups.len(), 1);
    assert_eq!(view.groups[0].origin, PrincipleOrigin::Set { id: general.id, name: "General".into(), language: None, general: true, adopted: true });
    assert_eq!(view.groups[0].principles.iter().map(|principle| principle.id).collect::<Vec<_>>(), [kept.id]);
}
