use rekall_core::voice::{SpeakerVoice, SpeechEvent, SpeechEvents, Utterance, VoiceLanguage, VoiceSpeaker};

pub struct SpeechService {
    speaker: Box<dyn VoiceSpeaker>,
}

impl SpeechService {
    pub fn new(speaker: Box<dyn VoiceSpeaker>) -> Self {
        Self { speaker }
    }

    pub fn voices(&self, language: VoiceLanguage) -> Vec<SpeakerVoice> {
        self.speaker.voices(language)
    }

    pub fn speak(&self, utterance: Utterance, events: SpeechEvents) {
        if utterance.text.trim().is_empty() {
            events(SpeechEvent::Finished);
            return;
        }
        self.speaker.speak(utterance, events);
    }

    pub fn silence(&self) {
        self.speaker.silence();
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/voice/service/speech_service_tests.rs"]
mod tests;
