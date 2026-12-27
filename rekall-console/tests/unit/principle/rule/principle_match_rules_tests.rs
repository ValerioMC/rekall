use rekall_kernel::Instant;

use super::*;
use crate::principle::{PrincipleFileProject, PrincipleFileUse};

fn topic(name: &str) -> principle_topic::Model {
    principle_topic::Model { id: Id::random(), name: name.into(), hint: None, position: 0, created_at: Instant::EPOCH, updated_at: Instant::EPOCH }
}

fn set(name: &str, parent_id: Option<Id>) -> principle_set::Model {
    principle_set::Model { id: Id::random(), parent_id, name: name.into(), description: None, general: false, file_patterns: None, package_names: None, created_at: Instant::EPOCH, updated_at: Instant::EPOCH }
}

fn held(topic_id: Id, body: &str) -> principle::Model {
    principle::Model {
        id: Id::random(),
        set_id: Some(Id::random()),
        project_id: None,
        topic_id,
        title: "Title".into(),
        body_markdown: body.into(),
        created_at: Instant::EPOCH,
        updated_at: Instant::EPOCH,
    }
}

fn source(language: &str, framework: Option<&str>) -> PrincipleFileSource {
    PrincipleFileSource {
        language: language.into(),
        framework: framework.map(str::to_string),
        description: Some(format!("About {}.", framework.unwrap_or(language))),
        file_patterns: None,
        package_names: None,
        usage: PrincipleFileUse::Whole,
        principles: vec![],
    }
}

fn file(sources: Vec<PrincipleFileSource>, topics: &[&str]) -> PrincipleFile {
    PrincipleFile {
        format: PrincipleFile::FORMAT.into(),
        version: PrincipleFile::VERSION,
        project: PrincipleFileProject { label: "vega".into(), title: "Vega".into() },
        topics: topics.iter().map(|name| PrincipleFileTopic { name: name.to_string(), hint: None }).collect(),
        sources,
        own: vec![],
    }
}

#[test]
fn a_principle_is_new_the_same_or_different() {
    let topics = [topic("Errors"), topic("Types")];
    let here = held(topics[0].id, "Text.");
    let entry = |topic, body_markdown| PrincipleFileEntry { topic, title: "Title", body_markdown };

    assert_eq!(state_of(entry("Errors", "Text."), None, &topics), PrincipleImportState::New);
    assert_eq!(state_of(entry("ERRORS", "Text."), Some(&here), &topics), PrincipleImportState::Same);
    assert_eq!(state_of(entry("Errors", "text."), Some(&here), &topics), PrincipleImportState::Different);
    assert_eq!(state_of(entry("Types", "Text."), Some(&here), &topics), PrincipleImportState::Different);
    assert_eq!(state_of(entry("Security", "Text."), Some(&here), &topics), PrincipleImportState::Different);
}

#[test]
fn a_framework_is_found_inside_its_own_language() {
    let (rust, sql) = (set("Rust", None), set("SQL", None));
    let axum = set("Axum", Some(rust.id));
    let sets = [rust.clone(), sql, axum.clone()];

    assert_eq!(set_of(&sets, &source("rust", Some("AXUM"))), Some(&axum));
    assert_eq!(set_of(&sets, &source("RUST", None)), Some(&rust));
    assert_eq!(set_of(&sets, &source("SQL", Some("Axum"))), None);
    assert_eq!(set_of(&sets, &source("Axum", None)), None);
}

#[test]
fn what_the_library_lacks_is_named_once() {
    let rust = set("Rust", None);
    let sets = [rust.clone(), set("Axum", Some(rust.id))];
    let sources = vec![source("rust", Some("axum")), source("Rust", Some("Tauri")), source("SQL", Some("SQLite")), source("sql", None)];
    let file = file(sources, &["errors", "Persistence"]);

    assert_eq!(new_languages(&file, &sets), ["SQL"]);
    assert_eq!(new_frameworks(&file, &sets), ["Tauri", "SQLite"]);
    let missing: Vec<&str> = new_topics(&file, &[topic("Errors")]).iter().map(|topic| topic.name.as_str()).collect();
    assert_eq!(missing, ["Persistence"]);
}

#[test]
fn a_language_takes_what_it_carries_from_its_own_entry() {
    let file = file(vec![source("SQL", Some("SQLite")), source("sql", None), source("Rust", Some("Axum"))], &[]);

    assert_eq!(language_source(&file, "SQL").and_then(|found| found.description.as_deref()), Some("About sql."));
    assert_eq!(language_source(&file, "Rust"), None);
}
