#[cfg(any(test, feature = "testing"))]
pub(super) mod scripted_voice_transcriber;
pub(super) mod voice_transcriber;

#[cfg(any(test, feature = "testing"))]
pub use scripted_voice_transcriber::ScriptedVoiceTranscriber;
pub use voice_transcriber::VoiceTranscriber;
