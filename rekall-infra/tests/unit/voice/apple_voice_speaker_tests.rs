use super::*;

#[test]
fn each_native_event_becomes_its_speech_event() {
    assert_eq!(decode_event(0, String::new), SpeechEvent::Started);
    assert_eq!(decode_event(1, String::new), SpeechEvent::Finished);
    assert_eq!(decode_event(2, String::new), SpeechEvent::Silenced);
    assert_eq!(decode_event(3, || "No voice.".into()), SpeechEvent::Failed("No voice.".into()));
}

#[test]
fn each_speed_is_read_at_the_rate_measured_for_it() {
    let rates = [SpeechSpeed::Slower, SpeechSpeed::Normal, SpeechSpeed::Faster, SpeechSpeed::Fastest].map(rate_of);

    assert_eq!(rates, [0.32, 0.5, 0.53, 0.59]);
}

#[test]
fn each_quality_of_macos_has_its_own_name() {
    assert_eq!([1, 2, 3].map(decode_quality), [VoiceQuality::Basic, VoiceQuality::Enhanced, VoiceQuality::Premium]);
}

#[test]
fn a_nul_inside_the_text_does_not_cut_the_sentence() {
    assert_eq!(native_text("Prima\0 e dopo.").to_str(), Ok("Prima e dopo."));
}
