use serde_json::{json, Value};

use super::*;

fn a_file() -> Value {
    json!({
        "format": "rekall-principles",
        "version": 1,
        "project": { "label": "vega", "title": "Vega" },
        "topics": [{ "name": "Errors", "hint": null }],
        "sources": [{
            "language": "Rust",
            "framework": null,
            "description": null,
            "use": "WHOLE",
            "principles": [{ "topic": "Errors", "title": "Return errors", "bodyMarkdown": "Use Result.", "leftOut": false }],
        }],
        "own": [{ "topic": "Errors", "title": "Ours", "bodyMarkdown": "Mine." }],
    })
}

fn changed(pointer: &str, value: Value) -> Value {
    let mut file = a_file();
    *file.pointer_mut(pointer).unwrap() = value;
    file
}

fn refusal(text: &str) -> String {
    match read_principle_file(text).unwrap_err() {
        RekallError::IllegalArgument(message) => message,
        other => panic!("{other:?}"),
    }
}

fn assert_refused(file: Value, parts: &[&str]) {
    let message = refusal(&file.to_string());
    for part in parts {
        assert!(message.contains(part), "'{message}' lacks '{part}'");
    }
}

#[test]
fn a_sound_file_is_read_and_its_names_are_tidied() {
    let mut raw = a_file();
    raw["sources"][0]["language"] = json!("  Rust ");
    raw["sources"][0]["principles"][0]["title"] = json!(" Return errors ");
    raw["own"][0]["topic"] = json!("errors ");

    let file = read_principle_file(&raw.to_string()).unwrap();

    assert_eq!(file.sources[0].language, "Rust");
    assert_eq!(file.sources[0].principles[0].title, "Return errors");
    assert_eq!(file.own[0].topic, "errors");
}

#[test]
fn text_that_is_not_a_principles_file_is_refused() {
    let without_version = json!({ "format": "rekall-principles" }).to_string();
    let other = changed("/format", json!("package-lock")).to_string();

    for text in ["", "not json", "[]", "{}", "{\"format\": 3, \"version\": 1}", &without_version, &other] {
        assert_eq!(refusal(text), "This is not a principles file.", "{text}");
    }
}

#[test]
fn a_newer_file_is_refused_before_its_body_is_read() {
    let newer = json!({ "format": "rekall-principles", "version": 2, "chapters": [] });

    assert_eq!(refusal(&newer.to_string()), "This file was written by a newer Rekall.");
}

#[test]
fn a_file_with_a_missing_part_says_which() {
    let mut file = a_file();
    file.as_object_mut().unwrap().remove("own");

    assert_refused(file, &["This principles file is damaged", "own"]);
}

#[test]
fn a_blank_or_too_long_value_names_its_place_and_title() {
    let principle = "/sources/0/principles/0";
    assert_refused(changed(&format!("{principle}/title"), json!(" ")), &["in Rust", "title must not be blank"]);
    assert_refused(changed(&format!("{principle}/title"), json!("x".repeat(201))), &["in Rust", "capped at 200"]);
    assert_refused(changed(&format!("{principle}/bodyMarkdown"), json!("x".repeat(20_001))), &["'Return errors' in Rust", "capped at 20000"]);
    assert_refused(changed("/own/0/bodyMarkdown", json!("x".repeat(20_001))), &["'Ours' in the project's own", "capped at 20000"]);
    assert_refused(changed("/sources/0/language", json!("")), &["name must not be blank"]);
    assert_refused(changed("/sources/0/framework", json!("")), &["(Rust)", "name must not be blank"]);
    assert_refused(changed("/sources/0/description", json!("x".repeat(501))), &["Rust", "capped at 500"]);
    assert_refused(changed("/topics/0/name", json!("x".repeat(81))), &["capped at 80"]);
}

#[test]
fn a_principle_without_a_text_is_read() {
    let file = read_principle_file(&changed("/own/0/bodyMarkdown", json!("")).to_string()).unwrap();

    assert_eq!(file.own[0].body_markdown, "");
}

#[test]
fn a_title_a_place_or_a_topic_held_twice_is_refused() {
    let mut twice = a_file();
    let mut again = twice["sources"][0]["principles"][0].clone();
    again["title"] = json!("RETURN ERRORS");
    twice["sources"][0]["principles"].as_array_mut().unwrap().push(again);
    assert_refused(twice, &["'RETURN ERRORS' in Rust", "twice"]);

    let mut place = a_file();
    let mut again = place["sources"][0].clone();
    again["language"] = json!("rust");
    place["sources"].as_array_mut().unwrap().push(again);
    assert_refused(place, &["The file holds rust twice."]);

    let mut topic = a_file();
    topic["topics"].as_array_mut().unwrap().push(json!({ "name": "errors", "hint": null }));
    assert_refused(topic, &["lists the topic 'errors' twice"]);
}

#[test]
fn one_title_in_two_places_is_read() {
    let mut raw = a_file();
    raw["own"][0]["title"] = json!("Return errors");
    let mut axum = raw["sources"][0].clone();
    axum["framework"] = json!("Axum");
    raw["sources"].as_array_mut().unwrap().push(axum);

    assert_eq!(read_principle_file(&raw.to_string()).unwrap().sources.len(), 2);
}

#[test]
fn a_topic_the_file_does_not_list_is_refused() {
    assert_refused(changed("/own/0/topic", json!("Security")), &["'Ours' in the project's own", "'Security'", "does not list"]);
}

#[test]
fn a_framework_under_general_is_refused_before_anything_is_imported() {
    let mut raw = a_file();
    raw["sources"][0]["language"] = json!("general");
    assert!(read_principle_file(&raw.to_string()).is_ok());

    raw["sources"][0]["framework"] = json!("Web");
    assert_refused(raw, &["Web (general)", "General holds no frameworks", "another language"]);
}
