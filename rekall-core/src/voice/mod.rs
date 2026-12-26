mod model;
mod port;

pub use model::{SpeakerVoice, SpeechEvent, SpeechSpeed, Utterance, VoiceEvent, VoiceLanguage, VoiceQuality};
pub use port::{SpeechEvents, VoiceEvents, VoiceSpeaker, VoiceTranscriber};
