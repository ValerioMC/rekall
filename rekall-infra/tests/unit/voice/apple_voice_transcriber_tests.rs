use super::*;

#[test]
fn native_events_keep_provisional_and_final_text_distinct() {
    assert_eq!(
        decode_event(2, || "caffè".into()),
        VoiceEvent::Provisional("caffè".into())
    );
    assert_eq!(
        decode_event(3, || "caffè.".into()),
        VoiceEvent::Final("caffè.".into())
    );
    assert_eq!(decode_event(4, String::new), VoiceEvent::Finished);
}
