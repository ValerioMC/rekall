use std::sync::Arc;

use rekall_core::voice::{validate_wav_chunk, VoiceLanguage, VoiceSelection, VoiceTranscriber};
use rekall_kernel::{Id, Result};
use rekall_store::SessionProvider;

use crate::voice::command::{FinishVoiceSessionCommand, StartVoiceSessionCommand, TranscribeVoiceChunkCommand};
use crate::voice::view::{VoiceChunkView, VoiceFinishView, VoiceOptionsView, VoiceSessionView};

/// Console service for live voice dictation options and ephemeral sessions.
#[derive(Clone)]
pub struct VoiceService {
    transcriber: Arc<dyn VoiceTranscriber>,
}

impl VoiceService {
    pub fn new(transcriber: Arc<dyn VoiceTranscriber>) -> Self {
        Self { transcriber }
    }

    pub async fn options(&self, provider: SessionProvider, model: Option<&str>) -> Result<VoiceOptionsView> {
        let model = model.map(str::trim).filter(|value| !value.is_empty());
        Ok(self.transcriber.options(provider, model).await?.into())
    }

    pub async fn start_session(&self, command: StartVoiceSessionCommand) -> Result<VoiceSessionView> {
        let language = match command.language.as_deref().map(str::trim).filter(|value| !value.is_empty()) {
            Some(raw) => VoiceLanguage::parse(raw)?,
            None => VoiceLanguage::Auto,
        };
        let selection = VoiceSelection {
            provider: command.provider,
            model: command.model.map(|m| m.trim().to_owned()).filter(|m| !m.is_empty()),
            effort: command.effort.map(|e| e.trim().to_owned()).filter(|e| !e.is_empty()),
            language,
        };
        Ok(self.transcriber.start_session(selection).await?.into())
    }

    pub async fn transcribe_chunk(&self, command: TranscribeVoiceChunkCommand) -> Result<VoiceChunkView> {
        let chunk = validate_wav_chunk(command.wav_bytes)?;
        Ok(self.transcriber.transcribe_chunk(command.session_id, chunk).await?.into())
    }

    pub async fn finish_session(&self, command: FinishVoiceSessionCommand) -> Result<VoiceFinishView> {
        let final_chunk = match command.final_wav_bytes {
            Some(bytes) if !bytes.is_empty() => Some(validate_wav_chunk(bytes)?),
            _ => None,
        };
        Ok(self.transcriber.finish_session(command.session_id, final_chunk).await?.into())
    }

    pub async fn cancel_session(&self, session_id: Id) -> Result<()> {
        self.transcriber.cancel_session(session_id).await
    }
}
