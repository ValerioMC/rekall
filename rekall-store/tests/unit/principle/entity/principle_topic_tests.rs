use super::*;

fn a_topic(name: &str, hint: Option<String>) -> Model {
    let now = Instant::now();
    Model { id: Id::random(), name: name.into(), hint, position: 0, created_at: now, updated_at: now }
}

#[test]
fn a_topic_at_both_caps_is_accepted() {
    let topic = a_topic(&"n".repeat(NAME_MAX_CHARACTERS), Some("h".repeat(HINT_MAX_CHARACTERS)));
    assert!(topic.validate().is_ok());
}

#[test]
fn a_blank_name_is_refused() {
    assert!(a_topic("  ", None).validate().unwrap_err().is_illegal_argument());
}

#[test]
fn a_name_over_its_cap_is_refused() {
    assert!(a_topic(&"n".repeat(NAME_MAX_CHARACTERS + 1), None).validate().unwrap_err().is_illegal_argument());
}

#[test]
fn a_hint_over_its_cap_is_refused() {
    let topic = a_topic("Errors", Some("h".repeat(HINT_MAX_CHARACTERS + 1)));
    assert!(topic.validate().unwrap_err().is_illegal_argument());
}
