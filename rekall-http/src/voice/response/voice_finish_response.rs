use rekall_console::voice::VoiceFinishView;
use rekall_core::voice::VoiceLanguage;
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceFinishResponse {
    pub text: String,
    pub detected_language: Option<VoiceLanguage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub formatting_applied: Option<bool>,
}

impl From<VoiceFinishView> for VoiceFinishResponse {
    fn from(view: VoiceFinishView) -> Self {
        Self {
            text: view.text,
            detected_language: view.detected_language,
            formatting_applied: view.formatting_applied,
        }
    }
}
