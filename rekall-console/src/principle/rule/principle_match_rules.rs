use rekall_kernel::Id;
use rekall_store::repository::equals_ignore_case;
use rekall_store::{principle, principle_set, principle_topic};

use crate::principle::model::principle_file_entry::PrincipleFileEntry;
use crate::principle::{PrincipleFile, PrincipleFileSource, PrincipleFileTopic, PrincipleImportState};

pub(in crate::principle) fn topic_named<'a>(topics: &'a [principle_topic::Model], name: &str) -> Option<&'a principle_topic::Model> {
    topics.iter().find(|topic| equals_ignore_case(&topic.name, name))
}

pub(in crate::principle) fn set_named<'a>(sets: &'a [principle_set::Model], parent_id: Option<Id>, name: &str) -> Option<&'a principle_set::Model> {
    sets.iter().find(|set| set.parent_id == parent_id && equals_ignore_case(&set.name, name))
}

pub(in crate::principle) fn set_of<'a>(sets: &'a [principle_set::Model], source: &PrincipleFileSource) -> Option<&'a principle_set::Model> {
    let language = set_named(sets, None, &source.language)?;
    match &source.framework {
        Some(framework) => set_named(sets, Some(language.id), framework),
        None => Some(language),
    }
}

pub(in crate::principle) fn state_of(
    entry: PrincipleFileEntry<'_>,
    held: Option<&principle::Model>,
    topics: &[principle_topic::Model],
) -> PrincipleImportState {
    let Some(held) = held else {
        return PrincipleImportState::New;
    };
    let same_topic = topic_named(topics, entry.topic).is_some_and(|topic| topic.id == held.topic_id);
    if same_topic && held.body_markdown == entry.body_markdown {
        PrincipleImportState::Same
    } else {
        PrincipleImportState::Different
    }
}

pub(in crate::principle) fn new_topics<'a>(file: &'a PrincipleFile, topics: &[principle_topic::Model]) -> Vec<&'a PrincipleFileTopic> {
    file.topics.iter().filter(|topic| topic_named(topics, &topic.name).is_none()).collect()
}

pub(in crate::principle) fn new_languages<'a>(file: &'a PrincipleFile, sets: &[principle_set::Model]) -> Vec<&'a str> {
    let mut names: Vec<&str> = Vec::new();
    for source in &file.sources {
        let known = set_named(sets, None, &source.language).is_some() || names.iter().any(|name| equals_ignore_case(name, &source.language));
        if !known {
            names.push(&source.language);
        }
    }
    names
}

pub(in crate::principle) fn new_frameworks<'a>(file: &'a PrincipleFile, sets: &[principle_set::Model]) -> Vec<&'a str> {
    file.sources.iter().filter(|source| set_of(sets, source).is_none()).filter_map(|source| source.framework.as_deref()).collect()
}

pub(in crate::principle) fn language_description<'a>(file: &'a PrincipleFile, language: &str) -> Option<&'a str> {
    file.sources
        .iter()
        .find(|source| source.framework.is_none() && equals_ignore_case(&source.language, language))
        .and_then(|source| source.description.as_deref())
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/principle_match_rules_tests.rs"]
mod tests;
