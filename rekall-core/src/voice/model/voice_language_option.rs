use serde::{Deserialize, Serialize};

use super::voice_language::VoiceLanguage;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceLanguageOption {
    pub code: VoiceLanguage,
    pub label: String,
}

impl VoiceLanguageOption {
    pub fn catalog() -> Vec<Self> {
        VoiceLanguage::ALL
            .into_iter()
            .map(|code| Self { code, label: code.label().to_owned() })
            .collect()
    }
}
