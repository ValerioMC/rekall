use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::principle_set::GENERAL_NAME;

use crate::principle::{NamedSet, PrincipleGroupView, PrincipleOrigin};

pub fn followed_sets(groups: &[PrincipleGroupView]) -> Vec<NamedSet> {
    groups
        .iter()
        .filter_map(|group| match &group.origin {
            PrincipleOrigin::Set { id, name, language, general: false, .. } => {
                Some(NamedSet { id: *id, name: name.clone(), language: language.clone() })
            }
            PrincipleOrigin::Set { .. } | PrincipleOrigin::Project => None,
        })
        .collect()
}

pub fn sets_named(followed: &[NamedSet], names: &[String]) -> Result<Vec<Id>> {
    let mut ids = Vec::new();
    for name in names.iter().map(|name| jstr::strip(name)) {
        if jstr::equals_ignore_case(name, GENERAL_NAME) {
            continue;
        }
        let id = set_named(followed, name)?.id;
        if !ids.contains(&id) {
            ids.push(id);
        }
    }
    Ok(ids)
}

pub fn names_to_choose_from(followed: &[NamedSet]) -> String {
    if followed.is_empty() {
        return "This project follows no language or framework, so a step names none.".to_string();
    }
    let labels: Vec<String> = followed.iter().map(NamedSet::label).collect();
    format!("This project follows: {}.", labels.join(", "))
}

fn set_named<'a>(followed: &'a [NamedSet], name: &str) -> Result<&'a NamedSet> {
    if let Some(set) = followed.iter().find(|set| jstr::equals_ignore_case(&set.label(), name)) {
        return Ok(set);
    }
    let frameworks: Vec<&NamedSet> =
        followed.iter().filter(|set| set.language.is_some() && jstr::equals_ignore_case(&set.name, name)).collect();
    match frameworks.as_slice() {
        [only] => Ok(only),
        _ => Err(RekallError::illegal(format!(
            "'{name}' names no single language or framework of this project. {} Nothing was written.",
            names_to_choose_from(followed)
        ))),
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/set_names_tests.rs"]
mod tests;
