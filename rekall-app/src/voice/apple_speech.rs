use super::SpeechService;
use rekall_infra::voice::AppleVoiceSpeaker;

pub fn apple_speech() -> SpeechService {
    SpeechService::new(Box::new(AppleVoiceSpeaker))
}
