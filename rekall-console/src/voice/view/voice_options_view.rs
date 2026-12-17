use rekall_core::voice::{
    LocalAsrStatus, VoiceEffortOption, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceOptions,
    VoiceUnavailableReason,
};
use rekall_store::SessionProvider;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VoiceOptionsView {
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

impl From<VoiceOptions> for VoiceOptionsView {
    fn from(options: VoiceOptions) -> Self {
        Self {
            provider: options.provider,
            mode: options.mode,
            available: options.available,
            unavailable_reason: options.unavailable_reason,
            unavailable_message: options.unavailable_message,
            models: options.models,
            selected_model: options.selected_model,
            efforts: options.efforts,
            default_effort: options.default_effort,
            languages: options.languages,
            local_asr: options.local_asr,
        }
    }
}
