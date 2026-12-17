use rekall_store::SessionProvider;
use serde::{Deserialize, Serialize};

use super::local_asr_status::LocalAsrStatus;
use super::voice_effort_option::VoiceEffortOption;
use super::voice_language_option::VoiceLanguageOption;
use super::voice_mode::VoiceMode;
use super::voice_model_option::VoiceModelOption;
use super::voice_unavailable_reason::VoiceUnavailableReason;

/// Normalized voice catalog for one provider and optional model selection.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VoiceOptions {
    pub provider: SessionProvider,
    pub mode: VoiceMode,
    pub available: bool,
    pub unavailable_reason: Option<VoiceUnavailableReason>,
    pub unavailable_message: Option<String>,
    pub models: Vec<VoiceModelOption>,
    pub selected_model: Option<String>,
    pub efforts: Vec<VoiceEffortOption>,
    pub default_effort: Option<String>,
    pub languages: Vec<VoiceLanguageOption>,
    pub local_asr: Option<LocalAsrStatus>,
}
