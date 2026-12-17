use rekall_console::voice::VoiceOptionsView;
use rekall_core::voice::{
    LocalAsrStatus, VoiceEffortOption, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceUnavailableReason,
};
use rekall_store::SessionProvider;
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceOptionsResponse {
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

impl From<VoiceOptionsView> for VoiceOptionsResponse {
    fn from(view: VoiceOptionsView) -> Self {
        Self {
            provider: view.provider,
            mode: view.mode,
            available: view.available,
            unavailable_reason: view.unavailable_reason,
            unavailable_message: view.unavailable_message,
            models: view.models,
            selected_model: view.selected_model,
            efforts: view.efforts,
            default_effort: view.default_effort,
            languages: view.languages,
            local_asr: view.local_asr,
        }
    }
}
