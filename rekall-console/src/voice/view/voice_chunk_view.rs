use rekall_core::voice::{VoiceChunkResult, VoiceLanguage};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VoiceChunkView {
    pub text: String,
    pub detected_language: Option<VoiceLanguage>,
    pub sequence: u32,
}

impl From<VoiceChunkResult> for VoiceChunkView {
    fn from(result: VoiceChunkResult) -> Self {
        Self {
            text: result.text,
            detected_language: result.detected_language,
            sequence: result.sequence,
        }
    }
}
