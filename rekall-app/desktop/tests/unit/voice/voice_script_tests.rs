use super::*;

#[test]
fn a_mac_that_cannot_dictate_is_still_offered_the_voices() {
    let script = script_for(false);

    assert!(script.contains("desktop.speak = "));
    assert!(!script.contains("desktop.startVoice = "));
}

#[test]
fn a_mac_that_can_dictate_is_offered_both() {
    let script = script_for(true);

    assert!(script.contains("desktop.speak = "));
    assert!(script.contains("desktop.startVoice = "));
}
