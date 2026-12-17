use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use rekall_core::claude::ClaudeModelReader;
use rekall_core::codex::CodexClient;
use rekall_core::voice::{
    VoiceAudioChunk, VoiceChunkResult, VoiceLanguage, VoiceMode, VoiceOptions,
    VoiceSelection, VoiceSessionInfo, VoiceTranscriber, MAX_VOICE_SESSION_DURATION_MS,
};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::SessionProvider;
use tokio::sync::Mutex;
use tracing::debug;

use crate::antigravity::AntigravityCli;
use crate::cli::{ClaudeCli, EnvironmentSource};
use crate::codex::CodexCli;
use crate::voice::antigravity_voice::{AntigravityVoice, AntigravityVoiceSession};
use crate::voice::cancel_signal::CancelSignal;
use crate::voice::claude_catalog::ClaudeVoiceCatalog;
use crate::voice::codex_catalog::CodexVoiceCatalog;
use crate::voice::text_guard::{append_transcript, continuity_tail};
use crate::voice::whisper_engine::WhisperEngine;

const DEFAULT_SESSION_TTL: Duration = Duration::from_secs(300);
const CONTINUITY_WORDS: usize = 16;

/// Implements `VoiceTranscriber` with ephemeral in-memory sessions across all three providers.
#[derive(Clone)]
pub struct LocalVoiceTranscriber {
    antigravity: AntigravityVoice,
    codex: CodexVoiceCatalog,
    claude: ClaudeVoiceCatalog,
    whisper: WhisperEngine,
    sessions: Arc<Mutex<HashMap<Id, SessionHandle>>>,
    session_ttl: Duration,
}

struct SessionHandle {
    cancel: CancelSignal,
    last_activity: Instant,
    state: Arc<Mutex<ActiveSession>>,
}

enum BackendSession {
    Antigravity(Box<AntigravityVoiceSession>),
    LocalAsr,
}

struct ActiveSession {
    backend: BackendSession,
    locked_language: Option<VoiceLanguage>,
    cumulative_ms: u32,
    sequence: u32,
    accumulated: String,
}

impl LocalVoiceTranscriber {
    pub fn new(
        antigravity_cli: AntigravityCli,
        codex_cli: CodexCli,
        codex_client: Arc<dyn CodexClient>,
        claude_cli: ClaudeCli,
        claude_models: Arc<dyn ClaudeModelReader>,
        voice_dir: PathBuf,
        shell: Arc<dyn EnvironmentSource>,
    ) -> Self {
        Self::with_components(
            AntigravityVoice::new(antigravity_cli),
            CodexVoiceCatalog::new(codex_cli, codex_client),
            ClaudeVoiceCatalog::new(claude_cli, claude_models),
            WhisperEngine::new(voice_dir, shell),
        )
    }

    pub fn with_components(
        antigravity: AntigravityVoice,
        codex: CodexVoiceCatalog,
        claude: ClaudeVoiceCatalog,
        whisper: WhisperEngine,
    ) -> Self {
        Self {
            antigravity,
            codex,
            claude,
            whisper,
            sessions: Arc::new(Mutex::new(HashMap::new())),
            session_ttl: DEFAULT_SESSION_TTL,
        }
    }

    pub fn with_session_ttl(mut self, ttl: Duration) -> Self {
        self.session_ttl = ttl;
        self
    }

    async fn purge_expired(&self) {
        let expired: Vec<SessionHandle> = {
            let mut map = self.sessions.lock().await;
            let expired_ids: Vec<Id> = map
                .iter()
                .filter(|(_, handle)| handle.last_activity.elapsed() >= self.session_ttl)
                .map(|(id, _)| *id)
                .collect();
            expired_ids.into_iter().filter_map(|id| map.remove(&id)).collect()
        };
        for handle in expired {
            handle.cancel.cancel();
            close_handle(handle).await;
        }
    }
}

#[async_trait]
impl VoiceTranscriber for LocalVoiceTranscriber {
    async fn options(&self, provider: SessionProvider, model: Option<&str>) -> Result<VoiceOptions> {
        match provider {
            SessionProvider::Antigravity => self.antigravity.options(model).await,
            SessionProvider::Codex => self.codex.options(model, &self.whisper).await,
            SessionProvider::Claude => self.claude.options(model, &self.whisper).await,
        }
    }

    async fn start_session(&self, selection: VoiceSelection) -> Result<VoiceSessionInfo> {
        self.purge_expired().await;
        let (backend, mode) = match selection.provider {
            SessionProvider::Antigravity => {
                let session = self
                    .antigravity
                    .open_session(selection.model.as_deref(), selection.effort.as_deref())
                    .await?;
                (BackendSession::Antigravity(Box::new(session)), VoiceMode::DirectAudio)
            }
            SessionProvider::Codex => {
                self.codex
                    .validate_selection(selection.model.as_deref(), selection.effort.as_deref())
                    .await?;
                let _ = self.whisper.require_ready().await?;
                (BackendSession::LocalAsr, VoiceMode::LocalAsr)
            }
            SessionProvider::Claude => {
                self.claude
                    .validate_selection(selection.model.as_deref(), selection.effort.as_deref())
                    .await?;
                let _ = self.whisper.require_ready().await?;
                (BackendSession::LocalAsr, VoiceMode::LocalAsr)
            }
        };

        let session_id = Id::random();
        let locked_language = selection.language.is_explicit().then_some(selection.language);
        let handle = SessionHandle {
            cancel: CancelSignal::new(),
            last_activity: Instant::now(),
            state: Arc::new(Mutex::new(ActiveSession {
                backend,
                locked_language,
                cumulative_ms: 0,
                sequence: 0,
                accumulated: String::new(),
            })),
        };
        self.sessions.lock().await.insert(session_id, handle);
        debug!(session_id = %session_id, provider = ?selection.provider, "Started voice dictation session");
        Ok(VoiceSessionInfo {
            session_id,
            provider: selection.provider,
            mode,
            language: selection.language,
        })
    }

    async fn transcribe_chunk(&self, session_id: Id, chunk: VoiceAudioChunk) -> Result<VoiceChunkResult> {
        self.purge_expired().await;
        let (cancel, state) = {
            let mut map = self.sessions.lock().await;
            let handle = map
                .get_mut(&session_id)
                .ok_or_else(|| RekallError::not_found("voice session", session_id))?;
            handle.last_activity = Instant::now();
            (handle.cancel.clone(), handle.state.clone())
        };

        let mut session = state.lock().await;
        let next_total = session.cumulative_ms.saturating_add(chunk.duration_ms);
        if next_total > MAX_VOICE_SESSION_DURATION_MS {
            return Err(RekallError::illegal("Voice session exceeds the 60-second cumulative limit."));
        }
        let active_language = session.locked_language.unwrap_or(VoiceLanguage::Auto);
        let continuity = continuity_tail(&session.accumulated, CONTINUITY_WORDS);

        let (text, detected) = match &mut session.backend {
            BackendSession::Antigravity(acp) => {
                acp.transcribe_chunk(&chunk.wav_bytes, active_language, &continuity, &cancel).await?
            }
            BackendSession::LocalAsr => {
                self.whisper
                    .transcribe_chunk(&chunk.wav_bytes, active_language, &continuity, &cancel)
                    .await?
            }
        };

        session.cumulative_ms = next_total;
        session.sequence += 1;
        // Lock the first confidently detected language on `auto` to prevent mid-sentence switches.
        if session.locked_language.is_none() {
            if let Some(lang) = detected.filter(|lang| lang.is_explicit()) {
                session.locked_language = Some(lang);
            }
        }
        append_transcript(&mut session.accumulated, &text);
        let effective_language = session.locked_language.or(detected);
        Ok(VoiceChunkResult {
            text,
            detected_language: effective_language,
            sequence: session.sequence,
        })
    }

    async fn cancel_session(&self, session_id: Id) -> Result<()> {
        let removed = self.sessions.lock().await.remove(&session_id);
        if let Some(handle) = removed {
            handle.cancel.cancel();
            close_handle(handle).await;
            debug!(session_id = %session_id, "Cancelled voice dictation session");
        }
        Ok(())
    }
}

async fn close_handle(handle: SessionHandle) {
    let mut session = handle.state.lock().await;
    let backend = std::mem::replace(&mut session.backend, BackendSession::LocalAsr);
    drop(session);
    if let BackendSession::Antigravity(acp) = backend {
        acp.close().await;
    }
}

#[cfg(test)]
#[path = "../../tests/unit/voice/voice_tests.rs"]
mod tests;
