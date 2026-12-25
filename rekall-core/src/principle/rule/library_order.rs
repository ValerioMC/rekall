use rekall_store::principle_set;

pub fn library_order(mut sets: Vec<principle_set::Model>) -> Vec<principle_set::Model> {
    sets.sort_by_cached_key(|set| (!set.general, set.name.to_lowercase(), set.id));
    let (languages, frameworks): (Vec<_>, Vec<_>) = sets.into_iter().partition(|set| set.parent_id.is_none());
    languages
        .into_iter()
        .flat_map(|language| {
            let of_language: Vec<_> = frameworks.iter().filter(|framework| framework.parent_id == Some(language.id)).cloned().collect();
            std::iter::once(language).chain(of_language)
        })
        .collect()
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/library_order_tests.rs"]
mod tests;
