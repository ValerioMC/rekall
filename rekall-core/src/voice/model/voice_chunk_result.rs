use serde::{Deserialize, Serialize};

use super::voice_language::VoiceLanguage;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceChunkResult {
    pub text: String,
    pub detected_language: Option<VoiceLanguage>,
    pub sequence: u32,
}
