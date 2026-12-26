use serde_json::json;

use super::*;

#[test]
fn an_event_is_sent_with_the_tags_the_dictation_events_use() {
    assert_eq!(serde_json::to_value(SpeechEvent::Started).unwrap(), json!({ "kind": "started" }));
    assert_eq!(
        serde_json::to_value(SpeechEvent::Failed("No voice.".into())).unwrap(),
        json!({ "kind": "failed", "text": "No voice." })
    );
}
