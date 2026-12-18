use super::VoiceService;
use rekall_infra::voice::AppleVoiceTranscriber;

pub fn apple_voice() -> VoiceService {
    VoiceService::new(Box::new(AppleVoiceTranscriber))
}
