use crate::voice::{VoiceEvent, VoiceLanguage};

pub type VoiceEvents = Box<dyn Fn(VoiceEvent) -> bool + Send>;

pub trait VoiceTranscriber: Send + Sync {
    fn available(&self) -> bool;
    fn start(&self, language: VoiceLanguage, events: VoiceEvents);
    fn rest(&self, resting: bool);
    fn stop(&self);
    fn cancel(&self);
}
