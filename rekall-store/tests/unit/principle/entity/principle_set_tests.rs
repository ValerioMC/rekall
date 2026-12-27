use super::*;

fn a_set(name: &str, description: Option<String>) -> Model {
    let now = Instant::now();
    Model { id: Id::random(), parent_id: None, name: name.into(), description, general: false, file_patterns: None, package_names: None, created_at: now, updated_at: now }
}

#[test]
fn a_set_at_both_caps_is_accepted() {
    let set = a_set(&"n".repeat(NAME_MAX_CHARACTERS), Some("d".repeat(DESCRIPTION_MAX_CHARACTERS)));
    assert!(set.validate().is_ok());
}

#[test]
fn a_blank_name_is_refused() {
    assert!(a_set("  ", None).validate().unwrap_err().is_illegal_argument());
}

#[test]
fn a_name_over_its_cap_is_refused() {
    assert!(a_set(&"n".repeat(NAME_MAX_CHARACTERS + 1), None).validate().unwrap_err().is_illegal_argument());
}

#[test]
fn a_description_over_its_cap_is_refused() {
    let set = a_set("Rust application", Some("d".repeat(DESCRIPTION_MAX_CHARACTERS + 1)));
    assert!(set.validate().unwrap_err().is_illegal_argument());
}

#[test]
fn recognition_is_accepted_at_its_cap_and_refused_over_it() {
    let full = Some("p".repeat(RECOGNITION_MAX_CHARACTERS));
    let over = Some("p".repeat(RECOGNITION_MAX_CHARACTERS + 1));
    let set = |file_patterns: Option<String>, package_names: Option<String>| Model { file_patterns, package_names, ..a_set("Rust", None) };

    assert!(set(full.clone(), full).validate().is_ok());
    assert!(set(over.clone(), None).validate().unwrap_err().is_illegal_argument());
    assert!(set(None, over).validate().unwrap_err().is_illegal_argument());
}
