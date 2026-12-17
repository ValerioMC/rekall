use rekall_core::voice::{VoiceLanguage, VoiceMode, VoiceSessionInfo};
use rekall_kernel::Id;
use rekall_store::SessionProvider;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VoiceSessionView {
    pub session_id: Id,
    pub provider: SessionProvider,
    pub mode: VoiceMode,
    pub language: VoiceLanguage,
}

impl From<VoiceSessionInfo> for VoiceSessionView {
    fn from(info: VoiceSessionInfo) -> Self {
        Self {
            session_id: info.session_id,
            provider: info.provider,
            mode: info.mode,
            language: info.language,
        }
    }
}
