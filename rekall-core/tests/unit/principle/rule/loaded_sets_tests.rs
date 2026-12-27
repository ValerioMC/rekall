use rekall_kernel::Instant;

use super::*;

fn set(name: &str, parent_id: Option<Id>) -> principle_set::Model {
    principle_set::Model {
        id: Id::random(), parent_id, name: name.into(), description: None, general: false, file_patterns: None,
        package_names: None, created_at: Instant::EPOCH, updated_at: Instant::EPOCH,
    }
}

#[test]
fn a_named_framework_brings_its_language_and_no_other_set() {
    let rust = set("Rust", None);
    let axum = set("Axum", Some(rust.id));
    let tokio = set("Tokio", Some(rust.id));
    let sets = [rust.clone(), axum.clone(), tokio];

    assert_eq!(with_languages(&sets, &HashSet::from([axum.id])), HashSet::from([axum.id, rust.id]));
}

#[test]
fn a_named_language_brings_none_of_its_frameworks() {
    let rust = set("Rust", None);
    let sets = [rust.clone(), set("Axum", Some(rust.id))];

    assert_eq!(with_languages(&sets, &HashSet::from([rust.id])), HashSet::from([rust.id]));
}
