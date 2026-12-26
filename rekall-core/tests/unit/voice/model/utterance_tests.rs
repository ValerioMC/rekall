use serde_json::json;

use super::*;

fn utterance(speed: &str) -> serde_json::Result<Utterance> {
    serde_json::from_value(json!({ "text": "Ciao.", "language": "it-IT", "speed": speed }))
}

#[test]
fn each_speed_of_the_settings_page_is_read() {
    let speeds: Vec<SpeechSpeed> = ["0.8", "1", "1.2", "1.5"].map(|speed| utterance(speed).unwrap().speed).into();

    assert_eq!(speeds, [SpeechSpeed::Slower, SpeechSpeed::Normal, SpeechSpeed::Faster, SpeechSpeed::Fastest]);
}

#[test]
fn a_speed_that_is_not_offered_is_refused() {
    assert!(utterance("3").is_err());
}

#[test]
fn the_voice_is_optional() {
    let chosen: Utterance = serde_json::from_value(
        json!({ "text": "Hi.", "language": "en-US", "voiceId": "com.apple.voice.premium.en-US.Ava", "speed": "1" }),
    )
    .unwrap();

    assert_eq!(chosen.voice_id.as_deref(), Some("com.apple.voice.premium.en-US.Ava"));
    assert_eq!(utterance("1").unwrap().voice_id, None);
}
