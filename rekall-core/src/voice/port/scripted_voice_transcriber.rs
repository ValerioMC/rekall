use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;

use async_trait::async_trait;
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::SessionProvider;

use crate::voice::model::{
    VoiceAudioChunk, VoiceChunkResult, VoiceFinishResult, VoiceLanguage, VoiceMode, VoiceOptions, VoiceSelection,
    VoiceSessionInfo,
};
use crate::voice::port::VoiceTranscriber;
use crate::voice::rule::MAX_VOICE_SESSION_DURATION_MS;

/// In-memory test double for `VoiceTranscriber`.
pub struct ScriptedVoiceTranscriber {
    state: Mutex<State>,
}

struct State {
    options: HashMap<(SessionProvider, Option<String>), VoiceOptions>,
    chunk_replies: VecDeque<Result<VoiceChunkResult>>,
    finish_replies: VecDeque<Result<VoiceFinishResult>>,
    sessions: HashMap<Id, SessionRecord>,
    started_selections: Vec<VoiceSelection>,
    cancelled: Vec<Id>,
}

struct SessionRecord {
    selection: VoiceSelection,
    cumulative_ms: u32,
    sequence: u32,
    accumulated: String,
    detected_language: Option<VoiceLanguage>,
}

impl Default for ScriptedVoiceTranscriber {
    fn default() -> Self {
        Self::new()
    }
}

impl ScriptedVoiceTranscriber {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(State {
                options: HashMap::new(),
                chunk_replies: VecDeque::new(),
                finish_replies: VecDeque::new(),
                sessions: HashMap::new(),
                started_selections: Vec::new(),
                cancelled: Vec::new(),
            }),
        }
    }

    pub fn set_options(&self, provider: SessionProvider, model: Option<&str>, options: VoiceOptions) {
        self.state.lock().expect("scripted lock").options.insert((provider, model.map(str::to_owned)), options);
    }

    pub fn push_chunk_reply(&self, reply: Result<VoiceChunkResult>) {
        self.state.lock().expect("scripted lock").chunk_replies.push_back(reply);
    }

    pub fn push_finish_reply(&self, reply: Result<VoiceFinishResult>) {
        self.state.lock().expect("scripted lock").finish_replies.push_back(reply);
    }

    pub fn started_selections(&self) -> Vec<VoiceSelection> {
        self.state.lock().expect("scripted lock").started_selections.clone()
    }

    pub fn cancelled_sessions(&self) -> Vec<Id> {
        self.state.lock().expect("scripted lock").cancelled.clone()
    }
}

#[async_trait]
impl VoiceTranscriber for ScriptedVoiceTranscriber {
    async fn options(&self, provider: SessionProvider, model: Option<&str>) -> Result<VoiceOptions> {
        let state = self.state.lock().expect("scripted lock");
        if let Some(found) = state.options.get(&(provider, model.map(str::to_owned))) {
            return Ok(found.clone());
        }
        if let Some(found) = state.options.get(&(provider, None)) {
            return Ok(found.clone());
        }
        Err(RekallError::conflict(format!("No scripted voice options configured for {provider:?}.")))
    }

    async fn start_session(&self, selection: VoiceSelection) -> Result<VoiceSessionInfo> {
        let mut state = self.state.lock().expect("scripted lock");
        let options = state
            .options
            .get(&(selection.provider, selection.model.clone()))
            .or_else(|| state.options.get(&(selection.provider, None)))
            .cloned();
        if let Some(opts) = &options {
            if !opts.available {
                return Err(RekallError::conflict(
                    opts.unavailable_message.clone().unwrap_or_else(|| "Voice provider is unavailable.".into()),
                ));
            }
            if let Some(model) = selection.model.as_deref() {
                if !opts.models.iter().any(|candidate| candidate.id == model) {
                    return Err(RekallError::illegal(format!("Model '{model}' is not valid for {}.", selection.provider.label())));
                }
            }
            if let Some(effort) = selection.effort.as_deref() {
                if !opts.efforts.iter().any(|candidate| candidate.id == effort) {
                    return Err(RekallError::illegal(format!("Effort '{effort}' is not supported by the selected model.")));
                }
            }
        }
        let session_id = Id::random();
        let mode = match selection.provider {
            SessionProvider::Antigravity => VoiceMode::DirectAudio,
            SessionProvider::Codex | SessionProvider::Claude => VoiceMode::LocalAsrWithRefinement,
        };
        let detected_language = selection.language.is_explicit().then_some(selection.language);
        state.started_selections.push(selection.clone());
        state.sessions.insert(
            session_id,
            SessionRecord {
                selection: selection.clone(),
                cumulative_ms: 0,
                sequence: 0,
                accumulated: String::new(),
                detected_language,
            },
        );
        Ok(VoiceSessionInfo { session_id, provider: selection.provider, mode, language: selection.language })
    }

    async fn transcribe_chunk(&self, session_id: Id, chunk: VoiceAudioChunk) -> Result<VoiceChunkResult> {
        let mut state = self.state.lock().expect("scripted lock");
        let next_reply = state.chunk_replies.pop_front();
        let session = state
            .sessions
            .get_mut(&session_id)
            .ok_or_else(|| RekallError::not_found("voice session", session_id))?;
        let next_total = session.cumulative_ms.saturating_add(chunk.duration_ms);
        if next_total > MAX_VOICE_SESSION_DURATION_MS {
            return Err(RekallError::illegal("Voice session exceeds the 60-second cumulative limit."));
        }
        session.cumulative_ms = next_total;
        session.sequence += 1;
        let reply = match next_reply {
            Some(result) => result?,
            None => VoiceChunkResult {
                text: format!("chunk-{}", session.sequence),
                detected_language: session.detected_language.or(Some(VoiceLanguage::It)),
                sequence: session.sequence,
            },
        };
        if !reply.text.is_empty() {
            if !session.accumulated.is_empty() {
                session.accumulated.push(' ');
            }
            session.accumulated.push_str(&reply.text);
        }
        if session.detected_language.is_none() {
            session.detected_language = reply.detected_language;
        }
        Ok(reply)
    }

    async fn finish_session(&self, session_id: Id, final_chunk: Option<VoiceAudioChunk>) -> Result<VoiceFinishResult> {
        if let Some(chunk) = final_chunk {
            let _ = self.transcribe_chunk(session_id, chunk).await?;
        }
        let mut state = self.state.lock().expect("scripted lock");
        let next_reply = state.finish_replies.pop_front();
        let session = state
            .sessions
            .remove(&session_id)
            .ok_or_else(|| RekallError::not_found("voice session", session_id))?;
        if let Some(reply) = next_reply {
            return reply;
        }
        let formatting_applied = match session.selection.provider {
            SessionProvider::Antigravity => None,
            SessionProvider::Codex | SessionProvider::Claude => Some(true),
        };
        Ok(VoiceFinishResult {
            text: session.accumulated,
            detected_language: session.detected_language,
            formatting_applied,
        })
    }

    async fn cancel_session(&self, session_id: Id) -> Result<()> {
        let mut state = self.state.lock().expect("scripted lock");
        state.sessions.remove(&session_id);
        state.cancelled.push(session_id);
        Ok(())
    }
}
