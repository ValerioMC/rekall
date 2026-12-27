use super::*;
use crate::principle::fixtures::{command, Fixture};
use crate::principle::{PrincipleChoiceCommand, PrincipleCommand, PrincipleSetCommand, PrincipleTopicCommand};

async fn exported(fixture: &Fixture, project_id: Id) -> PrincipleFile {
    let download = fixture.exporting.export(project_id).await.unwrap();
    serde_json::from_str(&download.text).unwrap()
}

fn titles(source: &PrincipleFileSource) -> Vec<(&str, bool)> {
    source.principles.iter().map(|principle| (principle.title.as_str(), principle.left_out)).collect()
}

async fn filed(fixture: &Fixture, title: &str, topic: &str) -> PrincipleCommand {
    PrincipleCommand { topic_id: Some(fixture.topic(topic).await.id), ..command(title, "Text.") }
}

#[tokio::test]
async fn a_whole_set_carries_what_the_project_leaves_out_marked() {
    let fixture = Fixture::new().await;
    let described = PrincipleSetCommand { name: Some("Rust".into()), description: Some("Any Rust code.".into()), ..Default::default() };
    let rust = fixture.sets.create(described).await.unwrap();
    fixture.shared(rust.id, "Kept").await;
    let left_out = fixture.shared(rust.id, "Left out").await;
    fixture.leave_out(fixture.vega, &[rust.id], &[left_out.id]).await;

    let file = exported(&fixture, fixture.vega).await;

    assert_eq!((file.format.as_str(), file.version), ("rekall-principles", 1));
    assert_eq!(file.project, PrincipleFileProject { label: "vega".into(), title: "Vega".into() });
    let [source] = file.sources.as_slice() else { panic!("{:?}", file.sources) };
    assert_eq!((source.language.as_str(), source.framework.as_deref()), ("Rust", None));
    assert_eq!((source.description.as_deref(), source.usage), (Some("Any Rust code."), PrincipleFileUse::Whole));
    assert_eq!(titles(source), [("Kept", false), ("Left out", true)]);
    assert_eq!(source.principles[0].body_markdown, "Kept.");
}

#[tokio::test]
async fn a_chosen_set_carries_only_the_picks() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let picked = fixture.shared(rust.id, "Picked").await;
    fixture.shared(rust.id, "Not picked").await;
    fixture.set("Unused").await;
    fixture.choose(fixture.vega, &[], &[picked.id]).await;

    let file = exported(&fixture, fixture.vega).await;

    assert_eq!(file.sources.len(), 1);
    assert_eq!(file.sources[0].usage, PrincipleFileUse::Chosen);
    assert_eq!(titles(&file.sources[0]), [("Picked", false)]);
}

#[tokio::test]
async fn a_framework_names_its_language_when_the_language_is_not_used() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let axum = fixture.framework(rust.id, "Axum").await;
    fixture.shared(axum.id, "Thin handlers").await;
    fixture.choose(fixture.vega, &[axum.id], &[]).await;

    let file = exported(&fixture, fixture.vega).await;

    assert_eq!(file.sources.len(), 1);
    assert_eq!((file.sources[0].language.as_str(), file.sources[0].framework.as_deref()), ("Rust", Some("Axum")));
}

#[tokio::test]
async fn sources_follow_the_library_and_each_carries_its_own_picks() {
    let fixture = Fixture::new().await;
    let sql = fixture.set("SQL").await;
    let rust = fixture.set("Rust").await;
    let axum = fixture.framework(rust.id, "Axum").await;
    let index = fixture.shared(sql.id, "Index").await;
    let handler = fixture.shared(axum.id, "Handler").await;
    let choice = PrincipleChoiceCommand { set_ids: vec![rust.id], principle_ids: vec![index.id, handler.id], left_out_ids: vec![] };
    fixture.adoption.replace(fixture.vega, choice).await.unwrap();

    let file = exported(&fixture, fixture.vega).await;

    let places: Vec<_> = file.sources.iter().map(|source| (source.language.as_str(), source.framework.as_deref(), titles(source))).collect();
    let expected = [("Rust", None, vec![]), ("Rust", Some("Axum"), vec![("Handler", false)]), ("SQL", None, vec![("Index", false)])];
    assert_eq!(places, expected);
}

#[tokio::test]
async fn a_projects_own_principles_travel_and_another_projects_do_not() {
    let fixture = Fixture::new().await;
    fixture.own(fixture.vega, "Mine").await;
    fixture.own(fixture.orion, "Theirs").await;

    let file = exported(&fixture, fixture.vega).await;

    assert!(file.sources.is_empty());
    assert_eq!(file.own, [PrincipleFileOwn { topic: "Other".into(), title: "Mine".into(), body_markdown: "Mine.".into() }]);
}

#[tokio::test]
async fn an_empty_set_taken_whole_is_worth_exporting() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    fixture.choose(fixture.vega, &[rust.id], &[]).await;

    let file = exported(&fixture, fixture.vega).await;

    assert_eq!(file.sources.len(), 1);
    assert!(file.sources[0].principles.is_empty());
    assert!(file.topics.is_empty());
}

#[tokio::test]
async fn only_the_topics_used_are_listed_and_they_order_the_principles() {
    let fixture = Fixture::new().await;
    let security = PrincipleTopicCommand { name: Some("Security".into()), hint: Some("Who may do what".into()) };
    fixture.topics.create(security).await.unwrap();
    let rust = fixture.set("Rust").await;
    for (title, topic) in [("Last", "Security"), ("First", "Errors")] {
        let principle = filed(&fixture, title, topic).await;
        fixture.principles.create_in_set(rust.id, principle).await.unwrap();
    }
    let own = filed(&fixture, "Own", "Testing").await;
    fixture.principles.create_in_project(fixture.vega, own).await.unwrap();
    fixture.choose(fixture.vega, &[rust.id], &[]).await;

    let file = exported(&fixture, fixture.vega).await;

    let names: Vec<&str> = file.topics.iter().map(|topic| topic.name.as_str()).collect();
    let library: Vec<String> = fixture.topics.list().await.unwrap().into_iter().map(|topic| topic.name).collect();
    let in_library_order: Vec<&str> = library.iter().map(String::as_str).filter(|name| ["Errors", "Security", "Testing"].contains(name)).collect();
    assert_eq!(names, in_library_order);
    assert_eq!(file.topics.last().unwrap().hint.as_deref(), Some("Who may do what"));
    assert_eq!(titles(&file.sources[0]), [("First", false), ("Last", false)]);
}

#[tokio::test]
async fn a_project_that_follows_nothing_has_nothing_to_export() {
    let fixture = Fixture::new().await;
    fixture.set("Rust").await;

    let nothing = fixture.exporting.export(fixture.vega).await.unwrap_err();
    let unknown = fixture.exporting.export(Id::random()).await.unwrap_err();

    assert!(matches!(&nothing, RekallError::Conflict(message) if message.contains("nothing to export")), "{nothing}");
    assert!(matches!(unknown, RekallError::NotFound(_)), "{unknown}");
}

#[tokio::test]
async fn the_same_state_gives_the_same_file() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    fixture.shared(rust.id, "One").await;
    fixture.shared(rust.id, "Two").await;
    fixture.own(fixture.vega, "Own").await;
    fixture.choose(fixture.vega, &[rust.id], &[]).await;

    let first = fixture.exporting.export(fixture.vega).await.unwrap();
    let second = fixture.exporting.export(fixture.vega).await.unwrap();

    assert_eq!(first, second);
    assert_eq!(first.file_name, "vega-principles.json");
    assert!(!first.text.contains(&rust.id.to_string()), "{}", first.text);
}

#[tokio::test]
async fn a_language_carries_its_patterns_and_a_framework_its_packages_too() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let axum = fixture.framework(rust.id, "Axum").await;
    let general = fixture.general().await;
    fixture.choose(fixture.vega, &[rust.id, axum.id, general.id], &[]).await;

    let file = exported(&fixture, fixture.vega).await;

    let lists: Vec<_> = file.sources.iter().map(|source| (source.file_patterns.clone(), source.package_names.clone())).collect();
    let expected = [(None, None), (Some(vec!["*.rs".to_string()]), None), (Some(Vec::new()), Some(vec!["axum".to_string()]))];
    assert_eq!(lists, expected);
}
