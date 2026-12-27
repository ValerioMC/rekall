use std::collections::HashSet;

use rekall_kernel::{Id, Instant};
use rekall_store::principle_set;

use super::*;
use crate::context::PieceKind;
use crate::principle::PrincipleView;

struct Library {
    rust: principle_set::Model,
    axum: principle_set::Model,
    vue: principle_set::Model,
    groups: Vec<PrincipleGroupView>,
}

impl Library {
    fn choice(&self, named: &[Id], by: NamedBy) -> CarriedPrinciples {
        let names = NamedPrinciples {
            named: named.iter().copied().collect(),
            sets: vec![self.rust.clone(), self.axum.clone(), self.vue.clone()],
            by,
        };
        CarriedPrinciples::Chosen(PrincipleChoice { groups: self.groups.clone(), names })
    }
}

fn set(name: &str, parent_id: Option<Id>) -> principle_set::Model {
    principle_set::Model {
        id: Id::random(), parent_id, name: name.into(), description: None, general: false,
        file_patterns: None, package_names: None, created_at: Instant::EPOCH, updated_at: Instant::EPOCH,
    }
}

fn group(origin: PrincipleOrigin) -> PrincipleGroupView {
    let principle = PrincipleView {
        id: Id::random(), topic_id: Id::random(), topic: "Errors".into(), title: "Title".into(), body_markdown: "Body.".into(),
        created_at: Instant::EPOCH, updated_at: Instant::EPOCH,
    };
    PrincipleGroupView { origin, principles: vec![principle] }
}

fn origin(of: &principle_set::Model, language: Option<&str>, general: bool) -> PrincipleOrigin {
    PrincipleOrigin::Set { id: of.id, name: of.name.clone(), language: language.map(str::to_string), general, adopted: true }
}

fn library() -> Library {
    let general = set("General", None);
    let rust = set("Rust", None);
    let axum = set("Axum", Some(rust.id));
    let vue = set("Vue", None);
    let groups = vec![
        group(origin(&general, None, true)),
        group(origin(&rust, None, false)),
        group(origin(&axum, Some("Rust"), false)),
        group(origin(&vue, None, false)),
        group(PrincipleOrigin::Project),
    ];
    Library { rust, axum, vue, groups }
}

fn step(number: usize, title: &str, named: &[Id]) -> NamingStep {
    NamingStep { number, title: title.into(), named: named.iter().copied().collect::<HashSet<Id>>() }
}

fn reasons(principles: &CarriedPrinciples) -> Vec<(String, bool, PieceReason)> {
    principle_pieces(principles, |_| 10).into_iter().map(|piece| (piece.name, piece.loads, piece.reason)).collect()
}

fn expected(rows: [(&str, PieceReason); 5]) -> Vec<(String, bool, PieceReason)> {
    rows.into_iter().map(|(name, reason)| (name.to_string(), reason != PieceReason::NotNamed, reason)).collect()
}

fn named_by_step(number: usize, title: &str, other_steps: usize) -> PieceReason {
    PieceReason::NamedByStep { number, title: title.into(), other_steps }
}

#[test]
fn a_named_set_says_the_first_step_that_names_it_and_how_many_others_do() {
    let library = library();
    let steps = vec![step(3, "Add the route", &[library.axum.id]), step(4, "Add the query", &[library.rust.id])];
    let principles = library.choice(&[library.axum.id, library.rust.id], NamedBy::Steps(steps));

    assert_eq!(
        reasons(&principles),
        expected([
            ("General", PieceReason::Always),
            ("Rust", named_by_step(3, "Add the route", 1)),
            ("Axum", named_by_step(3, "Add the route", 0)),
            ("Vue", PieceReason::NotNamed),
            ("", PieceReason::Always),
        ])
    );
}

#[test]
fn a_task_with_no_steps_names_its_sets_itself() {
    let library = library();

    assert_eq!(
        reasons(&library.choice(&[library.vue.id], NamedBy::Task)),
        expected([
            ("General", PieceReason::Always),
            ("Rust", PieceReason::NotNamed),
            ("Axum", PieceReason::NotNamed),
            ("Vue", PieceReason::NamedByTask),
            ("", PieceReason::Always),
        ])
    );
}

#[test]
fn a_project_without_auto_commit_loads_every_set_and_says_why() {
    let library = library();

    assert_eq!(
        reasons(&CarriedPrinciples::Whole(library.groups)),
        expected([
            ("General", PieceReason::Always),
            ("Rust", PieceReason::AutoCommitOff),
            ("Axum", PieceReason::AutoCommitOff),
            ("Vue", PieceReason::AutoCommitOff),
            ("", PieceReason::Always),
        ])
    );
}

#[test]
fn a_piece_keeps_its_kind_its_language_and_its_measure() {
    let pieces = principle_pieces(&CarriedPrinciples::Whole(library().groups), |_| 42);

    let kinds: Vec<(PieceKind, Option<&str>, usize)> =
        pieces.iter().map(|piece| (piece.kind, piece.language.as_deref(), piece.characters)).collect();
    assert_eq!(
        kinds,
        [
            (PieceKind::General, None, 42),
            (PieceKind::Language, None, 42),
            (PieceKind::Framework, Some("Rust"), 42),
            (PieceKind::Language, None, 42),
            (PieceKind::Own, None, 42),
        ]
    );
}
