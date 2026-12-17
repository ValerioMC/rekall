use serde::{Deserialize, Serialize};

use super::voice_language::VoiceLanguage;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceFinishResult {
    pub text: String,
    pub detected_language: Option<VoiceLanguage>,
    pub formatting_applied: Option<bool>,
}
