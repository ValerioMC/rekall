use super::*;

fn a_principle(title: &str, body: String) -> Model {
    let now = Instant::now();
    Model { id: Id::random(), set_id: Some(Id::random()), project_id: None, topic_id: Id::random(), title: title.into(), body_markdown: body, created_at: now, updated_at: now }
}

#[test]
fn a_principle_at_both_caps_is_accepted() {
    let principle = a_principle(&"t".repeat(TITLE_MAX_CHARACTERS), "b".repeat(BODY_MAX_CHARACTERS));
    assert!(principle.validate().is_ok());
}

#[test]
fn a_blank_title_is_refused() {
    assert!(a_principle(" ", "body".into()).validate().unwrap_err().is_illegal_argument());
}

#[test]
fn a_title_over_its_cap_is_refused() {
    let principle = a_principle(&"t".repeat(TITLE_MAX_CHARACTERS + 1), "body".into());
    assert!(principle.validate().unwrap_err().is_illegal_argument());
}

#[test]
fn a_body_over_its_cap_is_refused() {
    let principle = a_principle("How to define a method", "b".repeat(BODY_MAX_CHARACTERS + 1));
    assert!(principle.validate().unwrap_err().is_illegal_argument());
}
