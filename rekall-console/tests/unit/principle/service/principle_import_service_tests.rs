use std::sync::Arc;

use serde_json::{json, Value};

use super::*;
use crate::principle::fixtures::{announced, Fixture};
use crate::principle::{PrincipleChoiceCommand, PrincipleImportCommand};

const RETURN_ERRORS: &str = "Return errors";

fn principle(title: &str, body: &str) -> Value {
    json!({ "topic": "Other", "title": title, "bodyMarkdown": body, "leftOut": false })
}

fn left_out(title: &str) -> Value {
    json!({ "topic": "Other", "title": title, "bodyMarkdown": "Text.", "leftOut": true })
}

fn source(language: &str, usage: &str, principles: Vec<Value>) -> Value {
    json!({ "language": language, "framework": null, "description": format!("About {language}."), "use": usage, "principles": principles })
}

fn file(sources: Vec<Value>, own: Vec<Value>) -> Value {
    json!({
        "format": "rekall-principles",
        "version": 1,
        "project": { "label": "origin", "title": "Origin" },
        "topics": [{ "name": "Other", "hint": null }],
        "sources": sources,
        "own": own,
    })
}

async fn imported(fixture: &Fixture, project_id: Id, file: &Value, overwrite_ids: &[Id]) -> PrincipleImportView {
    let command = PrincipleImportCommand { file: file.to_string(), overwrite_ids: overwrite_ids.to_vec() };
    fixture.importing.import(project_id, command).await.unwrap()
}

async fn previewed(fixture: &Fixture, project_id: Id, file: &Value) -> PrincipleImportPreviewView {
    fixture.importing.preview(project_id, &file.to_string()).await.unwrap()
}

fn applying(view: &PrincipleImportView) -> Vec<&str> {
    view.principles.groups.iter().flat_map(|group| &group.principles).map(|principle| principle.title.as_str()).collect()
}

fn counts(view: &PrincipleImportView) -> (usize, usize, usize) {
    (view.added, view.rewritten, view.kept)
}

#[tokio::test]
async fn a_file_creates_what_the_library_lacks() {
    let fixture = Fixture::new().await;
    let mut raw = file(vec![source("SQL", "WHOLE", vec![]), source("Rust", "WHOLE", vec![])], vec![]);
    raw["topics"] = json!([{ "name": "Persistence", "hint": "Tables" }, { "name": "other", "hint": "Ignored" }, { "name": "Security", "hint": null }]);
    raw["sources"][1]["framework"] = json!("Axum");
    raw["sources"][1]["principles"] = json!([{ "topic": "Persistence", "title": "Thin", "bodyMarkdown": "Text.", "leftOut": false }]);

    let view = imported(&fixture, fixture.vega, &raw, &[]).await;

    assert_eq!((counts(&view), applying(&view)), ((1, 0, 0), vec!["Thin"]));
    let library = fixture.languages().await;
    let sets: Vec<_> = library.iter().map(|set| (set.name.as_str(), set.description.as_deref(), set.parent_id.is_some())).collect();
    assert_eq!(sets, [("Rust", None, false), ("Axum", Some("About Rust."), true), ("SQL", Some("About SQL."), false)]);
    let topics = fixture.topics.list().await.unwrap();
    let added: Vec<_> = topics.iter().rev().take(2).rev().map(|topic| (topic.name.as_str(), topic.hint.as_deref())).collect();
    assert_eq!(added, [("Persistence", Some("Tables")), ("Security", None)]);
    assert_ne!(fixture.topic("Other").await.hint.as_deref(), Some("Ignored"));
}

#[tokio::test]
async fn names_and_titles_match_ignoring_case() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    fixture.principles.create_in_set(rust.id, fixture.draft(RETURN_ERRORS, "Use Result.")).await.unwrap();
    fixture.principles.create_in_project(fixture.vega, fixture.draft("Ours", "Mine.")).await.unwrap();
    let raw = file(vec![source("RUST", "WHOLE", vec![principle("RETURN ERRORS", "Use Result.")])], vec![principle("OURS", "Mine.")]);

    let preview = previewed(&fixture, fixture.vega, &raw).await;
    let view = imported(&fixture, fixture.vega, &raw, &[]).await;

    assert!(preview.new_languages.is_empty() && preview.new_topics.is_empty());
    assert_eq!((preview.sources[0].principles[0].state, preview.own[0].state), (PrincipleImportState::Same, PrincipleImportState::Same));
    assert_eq!((counts(&view), applying(&view)), ((0, 0, 2), vec![RETURN_ERRORS, "Ours"]));
}

#[tokio::test]
async fn only_a_ticked_principle_takes_the_text_and_topic_of_the_file() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let ticked = fixture.shared(rust.id, "Ticked").await;
    let unticked = fixture.shared(rust.id, "Unticked").await;
    let mut raw = file(vec![source("Rust", "WHOLE", vec![principle("ticked", "New text."), principle("unticked", "New text.")])], vec![]);
    raw["topics"].as_array_mut().unwrap().push(json!({ "name": "Errors", "hint": null }));
    raw["sources"][0]["principles"][0]["topic"] = json!("Errors");

    let view = imported(&fixture, fixture.vega, &raw, &[ticked.id]).await;

    assert_eq!(counts(&view), (0, 1, 1));
    let library = fixture.languages().await;
    let texts: Vec<_> = library[0].principles.iter().map(|held| (held.title.as_str(), held.body_markdown.as_str(), held.topic_id)).collect();
    let errors = fixture.topic("Errors").await.id;
    assert_eq!(texts, [("Ticked", "New text.", errors), ("Unticked", "Unticked.", unticked.topic_id)]);
}

#[tokio::test]
async fn a_ticked_id_that_no_longer_differs_is_ignored() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let same = fixture.shared(rust.id, "Same").await;
    let elsewhere = fixture.shared(rust.id, "Elsewhere").await;
    let raw = file(vec![source("Rust", "CHOSEN", vec![principle("Same", "Same.")])], vec![]);

    let view = imported(&fixture, fixture.vega, &raw, &[same.id, elsewhere.id, Id::random()]).await;

    assert_eq!(counts(&view), (0, 0, 1));
    let library = fixture.languages().await;
    assert_eq!(library[0].principles.iter().map(|held| held.updated_at).collect::<Vec<_>>(), [same.updated_at, elsewhere.updated_at]);
}

#[tokio::test]
async fn new_principles_keep_the_order_of_the_file_on_a_clock_that_stands_still() {
    let now = Instant::from_epoch_seconds(1_800_000_000).unwrap();
    let fixture = Fixture::on_clock(Arc::new(move || now)).await;
    let titles: Vec<String> = (0..12).map(|index| format!("Principle {}", 11 - index)).collect();
    let listed = || titles.iter().map(|title| principle(title, "Text.")).collect::<Vec<_>>();
    let raw = file(vec![source("Rust", "WHOLE", listed())], listed());

    let view = imported(&fixture, fixture.vega, &raw, &[]).await;

    let expected: Vec<&str> = titles.iter().chain(&titles).map(String::as_str).collect();
    assert_eq!(applying(&view), expected);
}

#[tokio::test]
async fn a_set_already_whole_applies_what_the_file_applies_and_keeps_the_rest_left_out() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let followed = fixture.shared(rust.id, "Followed").await;
    let wanted = fixture.shared(rust.id, "Wanted").await;
    let unwanted = fixture.shared(rust.id, "Unwanted").await;
    fixture.leave_out(fixture.vega, &[rust.id], &[wanted.id, unwanted.id]).await;
    let raw = file(vec![source("Rust", "WHOLE", vec![left_out("Followed"), principle("Wanted", "Wanted."), left_out("Brought")])], vec![]);

    let preview = previewed(&fixture, fixture.vega, &raw).await;
    let view = imported(&fixture, fixture.vega, &raw, &[]).await;

    assert_eq!(applying(&view), [followed.title.as_str(), wanted.title.as_str()]);
    assert_eq!(view.principles.left_out_ids.len(), 2);
    assert!(view.principles.left_out_ids.contains(&unwanted.id));
    assert_eq!((preview.principles_after, preview.sources[0].applying_beyond_file), (2, 0));
}

#[tokio::test]
async fn what_the_project_followed_before_still_applies() {
    let fixture = Fixture::new().await;
    let sql = fixture.set("SQL").await;
    let picked = fixture.shared(sql.id, "Picked").await;
    let vue = fixture.set("Vue").await;
    fixture.shared(vue.id, "Whole").await;
    fixture.own(fixture.vega, "Own").await;
    fixture.choose(fixture.vega, &[vue.id], &[picked.id]).await;
    let raw = file(vec![source("SQL", "WHOLE", vec![left_out("Picked")]), source("Rust", "CHOSEN", vec![principle("New", "Text.")])], vec![]);

    let view = imported(&fixture, fixture.vega, &raw, &[]).await;

    assert_eq!(applying(&view), ["New", "Picked", "Whole", "Own"]);
}

#[tokio::test]
async fn the_preview_tells_what_the_import_then_does_and_writes_nothing() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let differs = fixture.shared(rust.id, "Differs").await;
    fixture.shared(rust.id, "Same").await;
    fixture.shared(rust.id, "Only here").await;
    fixture.choose(fixture.orion, &[rust.id], &[]).await;
    fixture.choose(fixture.vega, &[], &[differs.id]).await;
    let entries = vec![principle("Differs", "New text."), principle("Same", "Same."), principle("New", "Text."), left_out("Left out")];
    let raw = file(vec![source("Rust", "WHOLE", entries), source("SQL", "CHOSEN", vec![principle("Index", "Text.")])], vec![principle("Own", "Text.")]);
    let library = fixture.languages().await;
    let topics = fixture.topics.list().await.unwrap();
    let before = fixture.adoption.of_project(fixture.vega).await.unwrap();
    let mut events = fixture.listen();

    let preview = previewed(&fixture, fixture.vega, &raw).await;

    assert_eq!(preview.project_title, "Origin");
    assert_eq!((preview.new_languages.clone(), preview.new_frameworks.len()), (vec!["SQL".to_string()], 0));
    let states: Vec<_> = preview.sources[0].principles.iter().map(|entry| (entry.state, entry.left_out)).collect();
    use PrincipleImportState::{Different, New, Same};
    assert_eq!(states, [(Different, false), (Same, false), (New, false), (New, true)]);
    let held = preview.sources[0].principles[0].held.as_ref().unwrap();
    assert_eq!((held.id, held.body_markdown.as_str(), held.topic.as_str()), (differs.id, "Differs.", "Other"));
    assert_eq!(held.other_projects, ["Orion"]);
    assert!(preview.sources[0].principles[2].held.is_none());
    assert_eq!((preview.sources[0].applying_beyond_file, preview.sources[1].applying_beyond_file), (1, 0));
    assert!(preview.changes_choice);
    assert_eq!(fixture.languages().await, library);
    assert_eq!(fixture.topics.list().await.unwrap(), topics);
    assert_eq!(fixture.adoption.of_project(fixture.vega).await.unwrap(), before);
    assert!(announced(&mut events).is_empty());

    let view = imported(&fixture, fixture.vega, &raw, &[]).await;
    assert_eq!(applying(&view).len(), preview.principles_after);
}

#[tokio::test]
async fn a_file_with_nothing_new_may_still_change_what_the_project_follows() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    fixture.shared(rust.id, "Same").await;
    let raw = file(vec![source("Rust", "WHOLE", vec![principle("Same", "Same.")])], vec![]);

    let first = previewed(&fixture, fixture.vega, &raw).await;
    imported(&fixture, fixture.vega, &raw, &[]).await;
    let second = previewed(&fixture, fixture.vega, &raw).await;

    assert_eq!((first.changes_choice, first.principles_after), (true, 1));
    assert_eq!((second.changes_choice, second.principles_after), (false, 1));
}

#[tokio::test]
async fn an_import_is_announced_once_for_the_library_and_once_for_the_project() {
    let fixture = Fixture::new().await;
    let shared = file(vec![source("Rust", "WHOLE", vec![principle("One", "Text."), principle("Two", "Text.")])], vec![]);
    let own = file(vec![], vec![principle("Own", "Text.")]);
    let mut events = fixture.listen();

    imported(&fixture, fixture.vega, &shared, &[]).await;
    assert_eq!(announced(&mut events), [None, Some(fixture.vega)]);
    imported(&fixture, fixture.vega, &own, &[]).await;
    assert_eq!(announced(&mut events), [Some(fixture.vega)]);
}

#[tokio::test]
async fn a_failure_halfway_leaves_nothing_behind() {
    let fixture = Fixture::new().await;
    let mut raw = file(vec![source("Rust", "WHOLE", vec![principle("One", "Text.")])], vec![principle("Own", "Text.")]);
    raw["topics"].as_array_mut().unwrap().push(json!({ "name": "Persistence", "hint": null }));
    let trigger = "CREATE TRIGGER refuse_own BEFORE INSERT ON principle WHEN NEW.project_id IS NOT NULL BEGIN SELECT RAISE(ABORT, 'refused'); END";
    sea_orm::ConnectionTrait::execute_unprepared(&fixture.importing.ctx.db, trigger).await.unwrap();
    let topics = fixture.topics.list().await.unwrap();
    let mut events = fixture.listen();

    let command = PrincipleImportCommand { file: raw.to_string(), overwrite_ids: vec![] };
    fixture.importing.import(fixture.vega, command).await.unwrap_err();

    assert!(fixture.languages().await.is_empty());
    assert_eq!(fixture.topics.list().await.unwrap(), topics);
    assert!(fixture.adoption.of_project(fixture.vega).await.unwrap().set_ids.is_empty());
    assert!(announced(&mut events).is_empty());
}

#[tokio::test]
async fn an_unknown_project_and_a_wrong_file_are_refused() {
    let fixture = Fixture::new().await;
    let good = file(vec![], vec![]).to_string();
    let command = |file: &str| PrincipleImportCommand { file: file.into(), overwrite_ids: vec![] };

    assert!(matches!(fixture.importing.preview(Id::random(), &good).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.importing.import(Id::random(), command(&good)).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(fixture.importing.preview(fixture.vega, "nothing").await.unwrap_err().is_illegal_argument());
    assert!(fixture.importing.import(fixture.vega, command("nothing")).await.unwrap_err().is_illegal_argument());
}

#[tokio::test]
async fn an_exported_file_imports_into_a_project_that_then_exports_the_same() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let axum = fixture.framework(rust.id, "Axum").await;
    fixture.shared(rust.id, "Kept").await;
    let dropped = fixture.shared(rust.id, "Dropped").await;
    let picked = fixture.shared(axum.id, "Picked").await;
    fixture.own(fixture.vega, "Own").await;
    let choice = PrincipleChoiceCommand { set_ids: vec![rust.id], principle_ids: vec![picked.id], left_out_ids: vec![dropped.id] };
    fixture.adoption.replace(fixture.vega, choice).await.unwrap();
    let exported = fixture.exporting.export(fixture.vega).await.unwrap().text;

    let command = PrincipleImportCommand { file: exported.clone(), overwrite_ids: vec![] };
    fixture.importing.import(fixture.orion, command).await.unwrap();

    let again = fixture.exporting.export(fixture.orion).await.unwrap().text;
    assert_eq!(again.replace("orion", "vega").replace("Orion", "Vega"), exported);
}

#[tokio::test]
async fn general_travels_by_its_name_into_the_general_of_another_library() {
    let (here, there) = tokio::join!(Fixture::new(), Fixture::new());
    let general = here.general().await;
    here.shared(general.id, "Handle the refusals first").await;
    let dropped = here.shared(general.id, "Write no comments").await;
    here.leave_out(here.vega, &[general.id], &[dropped.id]).await;
    let exported = here.exporting.export(here.vega).await.unwrap().text;

    let preview = there.importing.preview(there.vega, &exported).await.unwrap();
    let command = PrincipleImportCommand { file: exported.clone(), overwrite_ids: vec![] };
    let view = there.importing.import(there.vega, command).await.unwrap();

    assert!(preview.new_languages.is_empty(), "{:?}", preview.new_languages);
    assert_eq!((view.principles.set_ids.clone(), applying(&view)), (vec![there.general().await.id], vec!["Handle the refusals first"]));
    assert!(there.languages().await.is_empty());
    assert_eq!(there.exporting.export(there.vega).await.unwrap().text, exported);
}

#[tokio::test]
async fn a_new_set_takes_the_lists_of_the_file_and_without_them_what_its_name_is_known_for() {
    let fixture = Fixture::new().await;
    let mut given = source("Rust", "WHOLE", vec![]);
    given["filePatterns"] = json!(["*.rs", "build.rs"]);
    let silent = source("SQL", "WHOLE", vec![]);

    imported(&fixture, fixture.vega, &file(vec![given, silent], vec![]), &[]).await;

    let patterns: Vec<(String, Vec<String>)> = fixture.languages().await.into_iter().map(|set| (set.name, set.file_patterns)).collect();
    let owned = |lines: &[&str]| lines.iter().map(|line| (*line).to_string()).collect::<Vec<_>>();
    assert_eq!(patterns, [("Rust".to_string(), owned(&["*.rs", "build.rs"])), ("SQL".to_string(), owned(&["*.sql", "**/migration/**", "**/migrations/**"]))]);
}

#[tokio::test]
async fn a_file_with_a_list_the_library_would_refuse_is_refused() {
    let fixture = Fixture::new().await;
    for (language, field, lines) in [("Rust", "filePatterns", json!(["src/["])), ("Rust", "packageNames", json!(["serde"])), ("General", "filePatterns", json!(["*.rs"]))] {
        let mut wrong = source(language, "WHOLE", vec![]);
        wrong[field] = lines;
        let command = PrincipleImportCommand { file: file(vec![wrong], vec![]).to_string(), overwrite_ids: vec![] };

        let refused = fixture.importing.import(fixture.vega, command).await.unwrap_err();

        assert!(refused.is_illegal_argument() && refused.to_string().contains(&format!("The place '{language}' cannot be imported")), "{refused}");
    }
    assert!(fixture.languages().await.is_empty());
}
