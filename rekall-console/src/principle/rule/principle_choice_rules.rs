use std::collections::BTreeSet;

use crate::principle::model::followed_choice::FollowedChoice;
use crate::principle::model::imported_source::ImportedSource;
use crate::principle::model::library_snapshot::LibrarySnapshot;
use crate::principle::model::set_principle::SetPrinciple;
use crate::principle::PrincipleFileUse;

pub(in crate::principle) fn choice_after(library: &LibrarySnapshot, sources: &[ImportedSource]) -> FollowedChoice {
    let followed: BTreeSet<SetPrinciple> = library.shared_principles().filter(|principle| library.choice.follows(principle)).collect();
    let mut after = library.choice.clone();
    for source in sources {
        match source.usage {
            PrincipleFileUse::Whole => {
                after.whole.insert(source.set_id);
            }
            PrincipleFileUse::Chosen => after.picked.extend(&source.applied),
        }
        after.left_out.retain(|principle| !source.applied.contains(principle));
        after.left_out.extend(source.left_out.iter().filter(|principle| !followed.contains(principle)));
    }
    settled(after)
}

pub(in crate::principle) fn settled(mut choice: FollowedChoice) -> FollowedChoice {
    let whole = &choice.whole;
    choice.picked.retain(|principle| !whole.contains(&principle.set_id));
    choice.left_out.retain(|principle| whole.contains(&principle.set_id));
    choice
}

pub(in crate::principle) fn shared_followed(library: &LibrarySnapshot, sources: &[ImportedSource], choice: &FollowedChoice) -> usize {
    let imported = sources.iter().flat_map(|source| source.applied.iter().chain(&source.left_out)).copied();
    let every: BTreeSet<SetPrinciple> = library.shared_principles().chain(imported).collect();
    every.iter().filter(|principle| choice.follows(principle)).count()
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/principle_choice_rules_tests.rs"]
mod tests;
