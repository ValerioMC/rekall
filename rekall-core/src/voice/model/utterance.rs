use serde::Deserialize;

use crate::voice::{SpeechSpeed, VoiceLanguage};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Utterance {
    pub text: String,
    pub language: VoiceLanguage,
    pub voice_id: Option<String>,
    pub speed: SpeechSpeed,
}

#[cfg(test)]
#[path = "../../../tests/unit/voice/model/utterance_tests.rs"]
mod tests;
