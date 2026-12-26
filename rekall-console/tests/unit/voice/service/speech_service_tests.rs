use std::sync::{Arc, Mutex};

use rekall_core::voice::SpeechSpeed;

use super::*;

#[derive(Clone, Default)]
struct RecordingSpeaker {
    spoken: Arc<Mutex<Vec<String>>>,
}

impl VoiceSpeaker for RecordingSpeaker {
    fn voices(&self, _: VoiceLanguage) -> Vec<SpeakerVoice> {
        Vec::new()
    }

    fn speak(&self, utterance: Utterance, _: SpeechEvents) {
        self.spoken.lock().unwrap().push(utterance.text);
    }

    fn silence(&self) {}
}

fn events_of(text: &str, speaker: &RecordingSpeaker) -> Vec<SpeechEvent> {
    let heard = Arc::new(Mutex::new(Vec::new()));
    let listener = heard.clone();
    let utterance = Utterance { text: text.into(), language: VoiceLanguage::English, voice_id: None, speed: SpeechSpeed::Normal };

    SpeechService::new(Box::new(speaker.clone())).speak(
        utterance,
        Box::new(move |event| {
            listener.lock().unwrap().push(event);
            true
        }),
    );

    let events = std::mem::take(&mut *heard.lock().unwrap());
    events
}

#[test]
fn a_blank_text_finishes_at_once_without_reaching_the_voice() {
    let speaker = RecordingSpeaker::default();

    assert_eq!(events_of(" \n\t", &speaker), [SpeechEvent::Finished]);
    assert!(speaker.spoken.lock().unwrap().is_empty());
}

#[test]
fn a_sentence_is_left_to_the_voice_to_report() {
    let speaker = RecordingSpeaker::default();

    assert_eq!(events_of("The discount comes first.", &speaker), []);
    assert_eq!(*speaker.spoken.lock().unwrap(), ["The discount comes first."]);
}
