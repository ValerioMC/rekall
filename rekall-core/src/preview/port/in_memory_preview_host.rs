use std::collections::HashMap;
use std::sync::Mutex;

use async_trait::async_trait;
use rekall_kernel::{Id, Instant, RekallError, Result};

use crate::claude::SessionKind;
use crate::preview::{PreviewComment, PreviewCommentOutcome, PreviewHost, PreviewSession};

/// In-memory `PreviewHost` test double that records active previews and submitted comments.
#[derive(Default)]
pub struct InMemoryPreviewHost {
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    sessions: HashMap<Id, PreviewSession>,
    comments: Vec<(Id, PreviewComment)>,
    next_port: u16,
    has_live_session: bool,
}

impl InMemoryPreviewHost {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(State { sessions: HashMap::new(), comments: Vec::new(), next_port: 49_152, has_live_session: true }),
        }
    }

    pub fn without_live_session() -> Self {
        let host = Self::new();
        host.state.lock().expect("never poisoned").has_live_session = false;
        host
    }

    pub fn recorded_comments(&self) -> Vec<(Id, PreviewComment)> {
        self.state.lock().expect("never poisoned").comments.clone()
    }
}

#[async_trait]
impl PreviewHost for InMemoryPreviewHost {
    async fn start(&self, task_id: Id, project_id: Id, task_code: String, target_url: String) -> Result<PreviewSession> {
        let mut state = self.state.lock().expect("never poisoned");
        if let Some(existing) = state.sessions.get(&task_id) {
            if existing.target_url == target_url {
                return Ok(existing.clone());
            }
        }
        let port = state.next_port;
        state.next_port = state.next_port.saturating_add(1);
        let session = PreviewSession {
            id: Id::random(),
            task_id,
            project_id,
            task_code,
            target_url,
            proxy_url: format!("http://127.0.0.1:{port}"),
            started_at: Instant::now(),
            comments_sent: 0,
        };
        state.sessions.insert(task_id, session.clone());
        Ok(session)
    }

    async fn stop(&self, task_id: Id) -> Option<PreviewSession> {
        self.state.lock().expect("never poisoned").sessions.remove(&task_id)
    }

    fn get(&self, task_id: Id) -> Option<PreviewSession> {
        self.state.lock().expect("never poisoned").sessions.get(&task_id).cloned()
    }

    fn list(&self) -> Vec<PreviewSession> {
        self.state.lock().expect("never poisoned").sessions.values().cloned().collect()
    }

    fn submit_comment(&self, task_id: Id, comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        let mut state = self.state.lock().expect("never poisoned");
        if !state.has_live_session {
            return Err(RekallError::conflict("No live session is running on this task. Open a chat or terminal session in Rekall first."));
        }
        let session = state
            .sessions
            .get_mut(&task_id)
            .ok_or_else(|| RekallError::not_found_msg(format!("No live preview is active for task {task_id}")))?;
        session.comments_sent += 1;
        let comments_sent = session.comments_sent;
        state.comments.push((task_id, comment));
        Ok(PreviewCommentOutcome { session_id: Id::random(), session_kind: SessionKind::Chat, comments_sent })
    }
}
