use rekall_kernel::{Id, Instant};

use super::*;

fn a_set(parent_id: Option<Id>, general: bool, files: &str, packages: &str) -> principle_set::Model {
    let now = Instant::now();
    principle_set::Model {
        id: Id::random(), parent_id, name: "Rust".into(), description: None, general,
        file_patterns: stored_lines(&[files.to_string()]), package_names: stored_lines(&[packages.to_string()]),
        created_at: now, updated_at: now,
    }
}

fn refusal(set: principle_set::Model) -> String {
    let refused = require_recognition(&set).unwrap_err();
    assert!(refused.is_illegal_argument(), "{refused}");
    refused.to_string()
}

#[test]
fn lines_are_stored_stripped_without_blanks_and_none_when_nothing_is_left() {
    let written = ["  *.rs ".to_string(), String::new(), "   ".to_string(), "*.sql".to_string()];

    assert_eq!(stored_lines(&written).as_deref(), Some("*.rs\n*.sql"));
    assert_eq!(lines_of(Some("*.rs\n\n *.sql \n")), ["*.rs", "*.sql"]);
    assert_eq!((stored_lines(&[" ".to_string()]), lines_of(None).len()), (None, 0));
}

#[test]
fn a_language_takes_patterns_and_a_framework_takes_both() {
    assert!(require_recognition(&a_set(None, false, "*.rs", "")).is_ok());
    assert!(require_recognition(&a_set(Some(Id::random()), false, "**/*.rs", "axum")).is_ok());
    assert!(require_recognition(&a_set(None, true, "", "")).is_ok());
}

#[test]
fn an_unreadable_pattern_is_refused_and_named() {
    assert!(refusal(a_set(None, false, "src/[", "")).contains("'src/['"));
}

#[test]
fn a_language_takes_no_package_names() {
    assert!(refusal(a_set(None, false, "", "serde")).contains("'Rust' is a language"));
}

#[test]
fn general_takes_neither_list() {
    for set in [a_set(None, true, "*.rs", ""), a_set(None, true, "", "serde")] {
        assert!(refusal(set).contains("General takes no file patterns or package names"));
    }
}
