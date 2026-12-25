use rekall_kernel::{Id, Instant};
use rekall_store::principle;

use super::*;

fn principle(set_id: Id) -> SetPrinciple {
    SetPrinciple { set_id, principle_id: Id::random() }
}

fn source(set_id: Id, usage: PrincipleFileUse, applied: &[SetPrinciple], left_out: &[SetPrinciple]) -> ImportedSource {
    ImportedSource { set_id, usage, applied: applied.to_vec(), left_out: left_out.to_vec() }
}

fn choice(whole: &[Id], picked: &[SetPrinciple], left_out: &[SetPrinciple]) -> FollowedChoice {
    FollowedChoice {
        whole: whole.iter().copied().collect(),
        picked: picked.iter().copied().collect(),
        left_out: left_out.iter().copied().collect(),
    }
}

fn library(choice: FollowedChoice, held: &[SetPrinciple]) -> LibrarySnapshot {
    let mut library = LibrarySnapshot { topics: vec![], sets: vec![], shared: Default::default(), own: vec![], choice };
    for principle in held {
        library.shared.entry(principle.set_id).or_default().push(row(principle));
    }
    library
}

fn row(principle: &SetPrinciple) -> principle::Model {
    principle::Model {
        id: principle.principle_id,
        set_id: Some(principle.set_id),
        project_id: None,
        topic_id: Id::random(),
        title: "Title".into(),
        body_markdown: String::new(),
        created_at: Instant::EPOCH,
        updated_at: Instant::EPOCH,
    }
}

#[test]
fn a_project_that_followed_nothing_follows_the_file() {
    let (rust, sql) = (Id::random(), Id::random());
    let (kept, dropped, index) = (principle(rust), principle(rust), principle(sql));
    let sources = [source(rust, PrincipleFileUse::Whole, &[kept], &[dropped]), source(sql, PrincipleFileUse::Chosen, &[index], &[])];

    let after = choice_after(&library(FollowedChoice::default(), &[]), &sources);

    assert_eq!(after, choice(&[rust], &[index], &[dropped]));
}

#[test]
fn what_the_project_had_stays_beside_what_the_file_brings() {
    let (rust, sql, vue) = (Id::random(), Id::random(), Id::random());
    let (picked, index) = (principle(sql), principle(sql));
    let before = choice(&[rust], &[picked], &[]);

    let after = choice_after(&library(before, &[picked]), &[source(sql, PrincipleFileUse::Chosen, &[index], &[]), source(vue, PrincipleFileUse::Whole, &[], &[])]);

    assert_eq!(after, choice(&[rust, vue], &[picked, index], &[]));
}

#[test]
fn a_principle_the_file_applies_is_no_longer_left_out_and_another_still_is() {
    let rust = Id::random();
    let (applied, untouched) = (principle(rust), principle(rust));
    let before = choice(&[rust], &[], &[applied, untouched]);

    for usage in [PrincipleFileUse::Whole, PrincipleFileUse::Chosen] {
        let after = choice_after(&library(before.clone(), &[applied, untouched]), &[source(rust, usage, &[applied], &[])]);
        assert_eq!(after, choice(&[rust], &[], &[untouched]), "{usage:?}");
    }
}

#[test]
fn a_principle_followed_before_is_never_left_out_by_the_file() {
    let (rust, sql) = (Id::random(), Id::random());
    let (through_the_set, picked) = (principle(rust), principle(sql));
    let before = choice(&[rust], &[picked], &[]);
    let sources = [source(rust, PrincipleFileUse::Whole, &[], &[through_the_set]), source(sql, PrincipleFileUse::Whole, &[], &[picked])];

    let after = choice_after(&library(before, &[through_the_set, picked]), &sources);

    assert!(after.follows(&through_the_set) && after.follows(&picked));
    assert_eq!(after, choice(&[rust, sql], &[], &[]));
}

#[test]
fn a_principle_new_to_a_set_already_whole_stays_left_out_as_in_the_file() {
    let rust = Id::random();
    let brought = principle(rust);

    let after = choice_after(&library(choice(&[rust], &[], &[]), &[]), &[source(rust, PrincipleFileUse::Whole, &[], &[brought])]);

    assert_eq!(after, choice(&[rust], &[], &[brought]));
}

#[test]
fn picks_inside_a_whole_set_and_exclusions_outside_one_are_dropped() {
    let (rust, sql) = (Id::random(), Id::random());

    let after = settled(choice(&[rust], &[principle(rust)], &[principle(sql)]));

    assert_eq!(after, choice(&[rust], &[], &[]));
}

#[test]
fn a_principle_both_in_the_library_and_in_the_file_counts_once() {
    let rust = Id::random();
    let (applied, dropped) = (principle(rust), principle(rust));
    let sources = [source(rust, PrincipleFileUse::Whole, &[applied], &[dropped])];
    let library = library(FollowedChoice::default(), &[applied]);

    let after = choice_after(&library, &sources);

    assert_eq!(shared_followed(&library, &sources, &after), 1);
}
