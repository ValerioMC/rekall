use super::*;

fn known(language: Option<&str>, name: &str) -> (Vec<String>, Vec<String>) {
    let recognition = known_by_name(language, name);
    (recognition.file_patterns, recognition.package_names)
}

fn lines(lines: &[&str]) -> Vec<String> {
    lines.iter().map(|line| (*line).to_string()).collect()
}

#[test]
fn a_language_and_a_framework_are_known_by_name_whatever_the_case() {
    assert_eq!(known(None, "rust"), (lines(&["*.rs"]), Vec::new()));
    assert_eq!(known(Some("RUST"), "seaorm"), (Vec::new(), lines(&["sea_orm"])));
    assert_eq!(known(Some("TypeScript"), "Vue"), (lines(&["*.vue"]), lines(&["vue"])));
    assert_eq!(known(None, "SQL").0, ["*.sql", "**/migration/**", "**/migrations/**"]);
}

#[test]
fn a_framework_is_known_only_under_its_language() {
    assert_eq!(known(Some("TypeScript"), "Axum"), (Vec::new(), Vec::new()));
    assert_eq!(known(None, "Axum"), (Vec::new(), Vec::new()));
    assert_eq!(known(Some("Rust"), "Python"), (Vec::new(), Vec::new()));
}

#[test]
fn an_unknown_name_is_recognised_by_nothing() {
    assert_eq!(known(None, "Fortran"), (Vec::new(), Vec::new()));
}

#[test]
fn every_known_pattern_can_be_read() {
    for found in KNOWN {
        for pattern in found.files {
            assert!(crate::principle::rule::recognition_rules::file_pattern(pattern).is_ok(), "{pattern}");
        }
    }
}
