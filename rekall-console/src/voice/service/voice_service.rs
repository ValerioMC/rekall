use rekall_core::voice::{VoiceEvents, VoiceLanguage, VoiceTranscriber};

pub struct VoiceService {
    transcriber: Box<dyn VoiceTranscriber>,
}

impl VoiceService {
    pub fn new(transcriber: Box<dyn VoiceTranscriber>) -> Self {
        Self { transcriber }
    }

    pub fn available(&self) -> bool {
        self.transcriber.available()
    }

    pub fn start(&self, language: VoiceLanguage, events: VoiceEvents) {
        self.transcriber.start(language, events);
    }

    pub fn rest(&self, resting: bool) {
        self.transcriber.rest(resting);
    }

    pub fn stop(&self) {
        self.transcriber.stop();
    }

    pub fn cancel(&self) {
        self.transcriber.cancel();
    }
}
