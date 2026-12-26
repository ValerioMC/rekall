use serde::Serialize;

use crate::voice::VoiceQuality;

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct SpeakerVoice {
    pub id: String,
    pub name: String,
    pub quality: VoiceQuality,
}
