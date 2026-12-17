use rekall_core::voice::{VoiceFinishResult, VoiceLanguage};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VoiceFinishView {
    pub text: String,
    pub detected_language: Option<VoiceLanguage>,
    pub formatting_applied: Option<bool>,
}

impl From<VoiceFinishResult> for VoiceFinishView {
    fn from(result: VoiceFinishResult) -> Self {
        Self {
            text: result.text,
            detected_language: result.detected_language,
            formatting_applied: result.formatting_applied,
        }
    }
}
