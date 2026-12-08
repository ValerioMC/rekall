use std::fs;

use rekall_diagram::DocumentCodec;
use serde_json::json;

use super::*;

/// `src/broker.rs`: 40 lines, with `fn open_session` on line 10.
fn project() -> tempfile::TempDir {
    let folder = tempfile::tempdir().unwrap();
    fs::create_dir_all(folder.path().join("src")).unwrap();
    let body: String = (1..=40).map(|n| if n == 10 { "fn open_session() {\n".to_string() } else { format!("line {n}\n") }).collect();
    fs::write(folder.path().join("src/broker.rs"), body).unwrap();
    folder
}

fn document(sources: serde_json::Value) -> DiagramDocument {
    DocumentCodec::from_value(json!({
        "sheets": [{ "mermaid": "flowchart LR\n  broker[Broker]", "links": { "broker": sources } }]
    }))
    .unwrap()
}

fn kinds(folder: &tempfile::TempDir, sources: serde_json::Value, hunks: Option<&BTreeMap<String, Vec<HunkHeader>>>) -> Vec<LinkDriftKind> {
    let folder = ProjectFolder::open(folder.path()).unwrap();
    LinkDriftAudit::drifted_links(&folder, &document(sources), hunks).into_iter().map(|link| link.kind).collect()
}

fn hunks(headers: &[&str]) -> BTreeMap<String, Vec<HunkHeader>> {
    BTreeMap::from([("src/broker.rs".to_string(), headers.iter().map(|header| HunkHeader::parse(header).unwrap()).collect())])
}

const SESSION: &str = "CredentialBroker::open_session";

#[test]
fn a_span_untouched_on_disk_and_in_the_diff_is_fresh() {
    let folder = project();
    let sources = json!([{ "file": "./src/broker.rs", "startLine": 10, "endLine": 14, "symbol": SESSION }]);
    assert!(kinds(&folder, sources.clone(), None).is_empty());
    assert!(kinds(&folder, sources, Some(&hunks(&["@@ -30,2 +30,4 @@"]))).is_empty());
}

#[test]
fn lines_added_above_a_span_shift_it_when_its_symbol_is_still_there() {
    let folder = project();
    let sources = json!([{ "file": "src/broker.rs", "startLine": 2, "endLine": 6, "symbol": SESSION }]);
    assert_eq!(kinds(&folder, sources, Some(&hunks(&["@@ -0,0 +1,4 @@"]))), vec![LinkDriftKind::Shifted { start_line: 6, end_line: 10 }]);
}

#[test]
fn a_hunk_inside_a_span_modifies_it() {
    let folder = project();
    let replaced = json!([{ "file": "src/broker.rs", "startLine": 10, "endLine": 14 }]);
    assert_eq!(kinds(&folder, replaced.clone(), Some(&hunks(&["@@ -12,1 +12,2 @@"]))), vec![LinkDriftKind::Modified]);
    assert_eq!(kinds(&folder, replaced, Some(&hunks(&["@@ -11,0 +12,3 @@"]))), vec![LinkDriftKind::Modified]);
    let whole_file = json!([{ "file": "src/broker.rs" }]);
    assert_eq!(kinds(&folder, whole_file, Some(&hunks(&["@@ -39,1 +39,1 @@"]))), vec![LinkDriftKind::Modified]);
}

#[test]
fn a_span_past_the_end_of_its_file_is_out_of_range() {
    let folder = project();
    let sources = json!([{ "file": "src/broker.rs", "startLine": 30, "endLine": 55 }]);
    assert_eq!(kinds(&folder, sources, None), vec![LinkDriftKind::OutOfRange { total_lines: 40 }]);
}

#[test]
fn a_symbol_no_longer_in_or_just_above_its_span_is_missing() {
    let folder = project();
    let margin = json!([{ "file": "src/broker.rs", "startLine": 13, "endLine": 20, "symbol": SESSION }]);
    assert!(kinds(&folder, margin, None).is_empty());
    let away = json!([{ "file": "src/broker.rs", "startLine": 20, "endLine": 25, "symbol": "Broker.open_session()" }]);
    assert_eq!(kinds(&folder, away, None), vec![LinkDriftKind::SymbolMissing]);
}

#[test]
fn a_file_gone_from_the_folder_is_missing_even_when_the_diff_deletes_it() {
    let folder = project();
    let sources = json!([{ "file": "src/helper.rs", "startLine": 1, "endLine": 3 }]);
    let deleted = BTreeMap::from([("src/helper.rs".to_string(), vec![HunkHeader::parse("@@ -1,30 +0,0 @@").unwrap()])]);
    assert_eq!(kinds(&folder, sources, Some(&deleted)), vec![LinkDriftKind::MissingFile]);
}

#[test]
fn the_cited_files_are_listed_once_as_git_compares_them() {
    let cited = document(json!([{ "file": "./src/broker.rs" }, { "file": "src/broker.rs", "startLine": 2 }, { "file": "src\\a.rs" }]));
    assert_eq!(LinkDriftAudit::cited_files(&cited), vec!["src/a.rs", "src/broker.rs"]);
}
