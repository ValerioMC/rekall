use rekall_kernel::Id;
use rekall_store::SessionProvider;
use serde::{Deserialize, Serialize};

use super::voice_language::VoiceLanguage;
use super::voice_mode::VoiceMode;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSessionInfo {
    pub session_id: Id,
    pub provider: SessionProvider,
    pub mode: VoiceMode,
    pub language: VoiceLanguage,
}
