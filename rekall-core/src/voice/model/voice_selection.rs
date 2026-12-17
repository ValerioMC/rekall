use rekall_store::SessionProvider;
use serde::{Deserialize, Serialize};

use super::voice_language::VoiceLanguage;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSelection {
    pub provider: SessionProvider,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub language: VoiceLanguage,
}
