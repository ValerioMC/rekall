use std::collections::HashSet;

use rekall_kernel::Id;
use rekall_store::principle_set;

pub fn with_languages(sets: &[principle_set::Model], named: &HashSet<Id>) -> HashSet<Id> {
    let languages = sets.iter().filter(|set| named.contains(&set.id)).filter_map(|set| set.parent_id);
    named.iter().copied().chain(languages).collect()
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/loaded_sets_tests.rs"]
mod tests;
