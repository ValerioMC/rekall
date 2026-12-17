use rekall_console::voice::VoiceChunkView;
use rekall_core::voice::VoiceLanguage;
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceChunkResponse {
    pub text: String,
    pub detected_language: Option<VoiceLanguage>,
    pub sequence: u32,
}

impl From<VoiceChunkView> for VoiceChunkResponse {
    fn from(view: VoiceChunkView) -> Self {
        Self {
            text: view.text,
            detected_language: view.detected_language,
            sequence: view.sequence,
        }
    }
}
