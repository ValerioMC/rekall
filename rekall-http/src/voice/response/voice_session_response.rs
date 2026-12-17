use rekall_console::voice::VoiceSessionView;
use rekall_core::voice::{VoiceLanguage, VoiceMode};
use rekall_kernel::Id;
use rekall_store::SessionProvider;
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSessionResponse {
    pub session_id: Id,
    pub provider: SessionProvider,
    pub mode: VoiceMode,
    pub language: VoiceLanguage,
}

impl From<VoiceSessionView> for VoiceSessionResponse {
    fn from(view: VoiceSessionView) -> Self {
        Self {
            session_id: view.session_id,
            provider: view.provider,
            mode: view.mode,
            language: view.language,
        }
    }
}
