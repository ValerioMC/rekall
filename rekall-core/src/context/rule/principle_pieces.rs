use rekall_kernel::Id;

use crate::context::{CarriedPrinciples, NamedBy, NamedPrinciples, NamingStep, PieceReason, PrincipleChoice, PrinciplePiece};
use crate::principle::{with_languages, PrincipleGroupView, PrincipleOrigin};

pub(in crate::context) fn principle_pieces(
    principles: &CarriedPrinciples,
    characters: impl Fn(&PrincipleGroupView) -> usize,
) -> Vec<PrinciplePiece> {
    let (groups, choice) = match principles {
        CarriedPrinciples::Whole(groups) => (groups, None),
        CarriedPrinciples::Chosen(choice) => (&choice.groups, Some(choice)),
        CarriedPrinciples::Counted(_) => return Vec::new(),
    };
    groups.iter().map(|group| PrinciplePiece::of(group, characters(group), reason_of(&group.origin, choice))).collect()
}

fn reason_of(origin: &PrincipleOrigin, choice: Option<&PrincipleChoice>) -> PieceReason {
    let PrincipleOrigin::Set { id, general: false, .. } = origin else {
        return PieceReason::Always;
    };
    match choice {
        Some(choice) => named_reason(&choice.names, *id),
        None => PieceReason::AutoCommitOff,
    }
}

fn named_reason(names: &NamedPrinciples, set_id: Id) -> PieceReason {
    if !with_languages(&names.sets, &names.named).contains(&set_id) {
        return PieceReason::NotNamed;
    }
    match &names.by {
        NamedBy::Task => PieceReason::NamedByTask,
        NamedBy::Steps(steps) => step_reason(names, steps, set_id),
    }
}

fn step_reason(names: &NamedPrinciples, steps: &[NamingStep], set_id: Id) -> PieceReason {
    let mut naming = steps.iter().filter(|step| with_languages(&names.sets, &step.named).contains(&set_id));
    let Some(first) = naming.next() else {
        return PieceReason::NotNamed;
    };
    PieceReason::NamedByStep { number: first.number, title: first.title.clone(), other_steps: naming.count() }
}

#[cfg(test)]
#[path = "../../../tests/unit/context/rule/principle_pieces_tests.rs"]
mod tests;
