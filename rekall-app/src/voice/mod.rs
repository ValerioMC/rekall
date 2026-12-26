mod apple_speech;
mod apple_voice;

pub use apple_speech::apple_speech;
pub use apple_voice::apple_voice;
pub use rekall_console::voice::{SpeechService, VoiceService};
pub use rekall_core::voice::{SpeakerVoice, SpeechEvent, Utterance, VoiceEvent, VoiceLanguage};
