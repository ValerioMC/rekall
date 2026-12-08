use super::*;

fn a_profile() -> Model {
    let now = Instant::now();
    Model {
        id: Id::random(),
        role: "Backend architect".into(),
        familiar_with: "Java, Spring, SQL".into(),
        learning: "Vue 3 reactivity".into(),
        preferences: "Diagrams and a review checklist".into(),
        created_at: now,
        updated_at: now,
    }
}

#[test]
fn a_profile_within_its_caps_is_valid() {
    assert!(a_profile().validate().is_ok());
}

#[test]
fn a_role_longer_than_its_cap_is_refused() {
    let profile = Model { role: "r".repeat(ROLE_MAX_CHARACTERS + 1), ..a_profile() };

    assert!(profile.validate().is_err());
}

#[test]
fn a_section_longer_than_its_cap_is_refused() {
    let profile = Model { learning: "l".repeat(SECTION_MAX_CHARACTERS + 1), ..a_profile() };

    assert!(profile.validate().is_err());
}
