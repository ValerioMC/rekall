use rekall_core::principle::{kept, kept_description, require_recognition, stored_lines};
use rekall_kernel::{Id, Instant, RekallError, Result};
use rekall_store::repository::equals_ignore_case;
use rekall_store::{principle, principle_set, principle_topic};
use serde::Deserialize;

use crate::principle::model::principle_file_entry::PrincipleFileEntry;
use crate::principle::{PrincipleFile, PrincipleFileSource, PrincipleFileTopic};

const OWN_PLACE: &str = "the project's own";

#[derive(Deserialize)]
struct Header {
    format: String,
    version: u64,
}

pub(in crate::principle) fn read_principle_file(text: &str) -> Result<PrincipleFile> {
    require_readable(text)?;
    let file = serde_json::from_str(text).map_err(|failure| RekallError::illegal(format!("This principles file is damaged: {failure}.")))?;
    let file = tidied(file);
    require_sound_topics(&file.topics)?;
    require_sound_places(&file.sources)?;
    for source in &file.sources {
        let entries: Vec<_> = source.principles.iter().map(|principle| principle.entry()).collect();
        require_sound_principles(&place_of(source), &entries, &file.topics)?;
    }
    let own: Vec<_> = file.own.iter().map(|principle| principle.entry()).collect();
    require_sound_principles(OWN_PLACE, &own, &file.topics)?;
    Ok(file)
}

fn require_readable(text: &str) -> Result<()> {
    let header: Option<Header> = serde_json::from_str(text).ok();
    let Some(header) = header.filter(|header| header.format == PrincipleFile::FORMAT && header.version > 0) else {
        return Err(RekallError::illegal("This is not a principles file."));
    };
    if header.version > u64::from(PrincipleFile::VERSION) {
        return Err(RekallError::illegal("This file was written by a newer Rekall."));
    }
    Ok(())
}

fn tidied(mut file: PrincipleFile) -> PrincipleFile {
    for topic in &mut file.topics {
        topic.name = kept(Some(&topic.name));
        topic.hint = kept_description(topic.hint.as_deref());
    }
    for source in &mut file.sources {
        source.language = kept(Some(&source.language));
        source.framework = source.framework.as_deref().map(|framework| kept(Some(framework)));
        source.description = kept_description(source.description.as_deref());
        for principle in &mut source.principles {
            principle.topic = kept(Some(&principle.topic));
            principle.title = kept(Some(&principle.title));
        }
    }
    for principle in &mut file.own {
        principle.topic = kept(Some(&principle.topic));
        principle.title = kept(Some(&principle.title));
    }
    file
}

fn require_sound_topics(topics: &[PrincipleFileTopic]) -> Result<()> {
    for (index, topic) in topics.iter().enumerate() {
        topic_row(topic).validate().map_err(|reason| refused(&format!("The topic '{}'", topic.name), &reason))?;
        if topics[..index].iter().any(|other| equals_ignore_case(&other.name, &topic.name)) {
            return Err(RekallError::illegal(format!("The file lists the topic '{}' twice.", topic.name)));
        }
    }
    Ok(())
}

fn require_sound_places(sources: &[PrincipleFileSource]) -> Result<()> {
    for (index, source) in sources.iter().enumerate() {
        let place = place_of(source);
        set_row(&source.language, None).validate().map_err(|reason| refused(&format!("The place '{place}'"), &reason))?;
        if source.framework.is_some() && equals_ignore_case(&source.language, principle_set::GENERAL_NAME) {
            return Err(RekallError::illegal(format!(
                "The place '{place}' cannot be imported. General holds no frameworks: give '{}' another language in the file.",
                source.language
            )));
        }
        let row = recognised_row(source);
        row.validate().and_then(|()| require_recognition(&row)).map_err(|reason| refused(&format!("The place '{place}'"), &reason))?;
        if sources[..index].iter().any(|other| is_same_place(other, source)) {
            return Err(RekallError::illegal(format!("The file holds {place} twice.")));
        }
    }
    Ok(())
}

fn require_sound_principles(place: &str, entries: &[PrincipleFileEntry<'_>], topics: &[PrincipleFileTopic]) -> Result<()> {
    for (index, entry) in entries.iter().enumerate() {
        let named = format!("The principle '{}' in {place}", entry.title);
        principle_row(entry).validate().map_err(|reason| refused(&named, &reason))?;
        if entries[..index].iter().any(|other| equals_ignore_case(other.title, entry.title)) {
            return Err(RekallError::illegal(format!("{named} is in the file twice.")));
        }
        if !topics.iter().any(|topic| equals_ignore_case(&topic.name, entry.topic)) {
            return Err(RekallError::illegal(format!("{named} is under the topic '{}', which the file does not list.", entry.topic)));
        }
    }
    Ok(())
}

fn refused(what: &str, reason: &RekallError) -> RekallError {
    RekallError::illegal(format!("{what} cannot be imported. {reason}"))
}

fn place_of(source: &PrincipleFileSource) -> String {
    match &source.framework {
        Some(framework) => format!("{framework} ({})", source.language),
        None => source.language.clone(),
    }
}

fn is_same_place(one: &PrincipleFileSource, other: &PrincipleFileSource) -> bool {
    let same_framework = match (&one.framework, &other.framework) {
        (Some(one), Some(other)) => equals_ignore_case(one, other),
        (None, None) => true,
        _ => false,
    };
    same_framework && equals_ignore_case(&one.language, &other.language)
}

fn topic_row(topic: &PrincipleFileTopic) -> principle_topic::Model {
    principle_topic::Model {
        id: Id::random(),
        name: topic.name.clone(),
        hint: topic.hint.clone(),
        position: 0,
        created_at: Instant::EPOCH,
        updated_at: Instant::EPOCH,
    }
}

fn set_row(name: &str, description: Option<String>) -> principle_set::Model {
    principle_set::Model {
        id: Id::random(),
        parent_id: None,
        name: name.to_string(),
        description,
        general: false,
        file_patterns: None,
        package_names: None,
        created_at: Instant::EPOCH,
        updated_at: Instant::EPOCH,
    }
}

fn recognised_row(source: &PrincipleFileSource) -> principle_set::Model {
    let name = source.framework.as_ref().unwrap_or(&source.language);
    principle_set::Model {
        parent_id: source.framework.as_ref().map(|_| Id::random()),
        general: source.framework.is_none() && equals_ignore_case(&source.language, principle_set::GENERAL_NAME),
        file_patterns: source.file_patterns.as_deref().and_then(stored_lines),
        package_names: source.package_names.as_deref().and_then(stored_lines),
        ..set_row(name, source.description.clone())
    }
}

fn principle_row(entry: &PrincipleFileEntry<'_>) -> principle::Model {
    let id = Id::random();
    principle::Model {
        id,
        set_id: Some(id),
        project_id: None,
        topic_id: id,
        title: entry.title.to_string(),
        body_markdown: entry.body_markdown.to_string(),
        created_at: Instant::EPOCH,
        updated_at: Instant::EPOCH,
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/principle_file_rules_tests.rs"]
mod tests;
