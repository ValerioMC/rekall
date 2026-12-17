use async_trait::async_trait;
use rekall_kernel::{Id, Result};
use rekall_store::SessionProvider;

use crate::voice::model::{
    VoiceAudioChunk, VoiceChunkResult, VoiceFinishResult, VoiceOptions, VoiceSelection, VoiceSessionInfo,
};

/// Machine-side port for live voice dictation across configured session providers.
#[async_trait]
pub trait VoiceTranscriber: Send + Sync {
    async fn options(&self, provider: SessionProvider, model: Option<&str>) -> Result<VoiceOptions>;
    async fn start_session(&self, selection: VoiceSelection) -> Result<VoiceSessionInfo>;
    async fn transcribe_chunk(&self, session_id: Id, chunk: VoiceAudioChunk) -> Result<VoiceChunkResult>;
    async fn finish_session(&self, session_id: Id, final_chunk: Option<VoiceAudioChunk>) -> Result<VoiceFinishResult>;
    async fn cancel_session(&self, session_id: Id) -> Result<()>;
}
