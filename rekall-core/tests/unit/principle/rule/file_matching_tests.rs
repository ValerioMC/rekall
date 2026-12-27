use rekall_kernel::Instant;

use super::*;

fn a_set(name: &str, parent: Option<&principle_set::Model>, files: &str, packages: &str) -> principle_set::Model {
    let now = Instant::now();
    principle_set::Model {
        id: Id::random(), parent_id: parent.map(|parent| parent.id), name: name.into(), description: None, general: false,
        file_patterns: (!files.is_empty()).then(|| files.to_string()), package_names: (!packages.is_empty()).then(|| packages.to_string()),
        created_at: now, updated_at: now,
    }
}

fn rust() -> principle_set::Model {
    a_set("Rust", None, "*.rs", "")
}

fn holding(sets: &[principle_set::Model], path: &str, text: Option<&str>) -> Vec<String> {
    let found = sets_holding(sets, path, text);
    sets.iter().filter(|set| found.contains(&set.id)).map(|set| set.name.clone()).collect()
}

#[test]
fn a_language_with_patterns_holds_the_files_that_match_one() {
    let sets = [a_set("TypeScript", None, "*.ts\n*.vue", "")];

    assert_eq!(holding(&sets, "rekall-ui/src/App.vue", None), ["TypeScript"]);
    assert!(holding(&sets, "rekall-ui/src/main.css", None).is_empty());
}

#[test]
fn a_language_without_patterns_holds_every_file() {
    let sets = [a_set("Cobol", None, "", "")];

    assert_eq!(holding(&sets, "anything/at.all", None), ["Cobol"]);
}

#[test]
fn a_pattern_without_a_slash_matches_the_name_in_any_folder_and_one_with_a_slash_the_path() {
    let sets = [a_set("Named", None, "Cargo.toml", ""), a_set("Placed", None, "src/*.rs", "")];

    assert_eq!(holding(&sets, "rekall-core/Cargo.toml", None), ["Named"]);
    assert_eq!(holding(&sets, "src/lib.rs", None), ["Placed"]);
    assert!(holding(&sets, "src/model/lib.rs", None).is_empty());
}

#[test]
fn a_framework_is_looked_for_only_in_the_files_of_its_language() {
    let language = rust();
    let axum = a_set("Axum", Some(&language), "", "axum");
    let sets = [language, axum];

    assert_eq!(holding(&sets, "src/routes.rs", Some("use axum::Router;")), ["Rust", "Axum"]);
    assert!(holding(&sets, "README.md", Some("Served with axum.")).is_empty());
}

#[test]
fn a_framework_holds_a_file_that_matches_one_of_its_patterns() {
    let language = a_set("TypeScript", None, "*.ts\n*.vue", "");
    let vue = a_set("Vue", Some(&language), "*.vue", "vue");
    let sets = [language, vue];

    assert_eq!(holding(&sets, "src/App.vue", Some("<template />")), ["TypeScript", "Vue"]);
    assert_eq!(holding(&sets, "src/main.ts", Some("import { createApp } from 'vue'")), ["TypeScript", "Vue"]);
    assert_eq!(holding(&sets, "src/sum.ts", Some("export const sum = 1")), ["TypeScript"]);
}

#[test]
fn a_package_counts_only_as_a_whole_word() {
    let language = rust();
    let axum = a_set("Axum", Some(&language), "", "axum");
    let sets = [language, axum];

    for text in ["axum::Router", "let app = my_axum_copy + axum;", "(axum)"] {
        assert_eq!(holding(&sets, "a.rs", Some(text)), ["Rust", "Axum"], "{text}");
    }
    for text in ["my_axum_copy::Router", "axumite", "preaxum"] {
        assert_eq!(holding(&sets, "a.rs", Some(text)), ["Rust"], "{text}");
    }
}

#[test]
fn a_framework_with_neither_list_holds_every_file_of_its_language() {
    let language = rust();
    let sets = [a_set("Actix", Some(&language), "", ""), language];

    assert_eq!(holding(&sets, "a.rs", None), ["Actix", "Rust"]);
    assert!(holding(&sets, "a.ts", None).is_empty());
}

#[test]
fn a_file_without_text_is_matched_by_its_path_alone() {
    let language = rust();
    let axum = a_set("Axum", Some(&language), "", "axum");
    let sets = [language, axum];

    assert_eq!(holding(&sets, "src/routes.rs", None), ["Rust"]);
}

#[test]
fn general_is_never_matched() {
    let general = principle_set::Model { general: true, ..a_set("General", None, "", "") };

    assert!(holding(&[general], "a.rs", None).is_empty());
}

#[test]
fn a_migration_written_in_rust_belongs_to_both_rust_and_sql() {
    let sets = [rust(), a_set("SQL", None, "*.sql\n**/migration/**\n**/migrations/**", "")];

    assert_eq!(holding(&sets, "rekall-store/src/migration/m121_principle_set_files.rs", None), ["Rust", "SQL"]);
    assert_eq!(holding(&sets, "migrations/001.rs", None), ["Rust", "SQL"]);
}
