use crate::voice::{SpeakerVoice, SpeechEvent, Utterance, VoiceLanguage};

pub type SpeechEvents = Box<dyn Fn(SpeechEvent) -> bool + Send>;

pub trait VoiceSpeaker: Send + Sync {
    fn voices(&self, language: VoiceLanguage) -> Vec<SpeakerVoice>;
    fn speak(&self, utterance: Utterance, events: SpeechEvents);
    fn silence(&self);
}
