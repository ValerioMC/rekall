use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, Weak};

use async_trait::async_trait;
use rekall_core::chat::ChatPipe;
use rekall_core::claude::{SessionKind, TerminalHost, TerminalPipe, TerminalView};
use rekall_core::events::EventBus;
use rekall_core::preview::{
    format_preview_approval, format_preview_comment, MockupReviewService, PreviewComment,
    PreviewCommentOutcome, PreviewHost, PreviewPaths, PreviewSession, PreviewSessionStreamEvent,
    PreviewStreamAction,
};
use rekall_core::Clock;
use rekall_kernel::{Id, InternalFailure, RekallError, Result};

use super::{
    MockupApprovalOutcome, MockupBridge, MockupPaths, MockupServer, MockupSessionStatus,
    MockupSnapshot,
};

const BRACKETED_PASTE_START: &str = "\x1b[200~";
const BRACKETED_PASTE_END: &str = "\x1b[201~";

pub struct LocalPreviewHost {
    core: Arc<PreviewCore>,
    clock: Clock,
}

struct PreviewCore {
    sessions: Arc<dyn TerminalHost>,
    chat_pipe: Arc<dyn ChatPipe>,
    terminal_pipe: Arc<dyn TerminalPipe>,
    mockup_reviews: MockupReviewService,
    events: EventBus,
    data_root: Option<PathBuf>,
    meta: Mutex<HashMap<Id, PreviewSession>>,
    listeners: tokio::sync::Mutex<Option<HashMap<Id, MockupServer>>>,
}

struct TaskMockupBridge {
    task_id: Id,
    task_code: String,
    core: Weak<PreviewCore>,
}

impl TaskMockupBridge {
    fn core(&self) -> Result<Arc<PreviewCore>> {
        self.core
            .upgrade()
            .ok_or_else(|| RekallError::conflict("The mockup is no longer published."))
    }
}

#[async_trait]
impl MockupBridge for TaskMockupBridge {
    fn status(&self) -> MockupSessionStatus {
        let Some(core) = self.core.upgrade() else {
            return MockupSessionStatus {
                task_code: self.task_code.clone(),
                comments_sent: 0,
                has_live_session: false,
            };
        };
        let meta = core.meta.lock().expect("preview meta lock never poisoned");
        MockupSessionStatus {
            task_code: self.task_code.clone(),
            comments_sent: meta
                .get(&self.task_id)
                .map_or(0, |session| session.comments_sent),
            has_live_session: core.find_live_session(self.task_id).is_some(),
        }
    }

    fn submit_comment(
        &self,
        revision: Id,
        comment: PreviewComment,
    ) -> Result<PreviewCommentOutcome> {
        self.core()?.submit_comment(self.task_id, revision, comment)
    }

    async fn approve(
        &self,
        revision: Id,
        snapshot: MockupSnapshot,
    ) -> Result<MockupApprovalOutcome> {
        self.core()?.approve(self.task_id, revision, snapshot).await
    }
}

impl PreviewCore {
    fn data_root(&self) -> Result<PathBuf> {
        self.data_root
            .clone()
            .ok_or_else(|| RekallError::conflict("Mockup review requires a data directory."))
    }

    fn find_live_session(&self, task_id: Id) -> Option<TerminalView> {
        self.sessions.work_session_for(task_id).or_else(|| {
            self.sessions
                .list()
                .into_iter()
                .find(|view| view.live && view.task_id == Some(task_id))
        })
    }

    fn send_to_session(&self, session: &TerminalView, text: &str) -> Result<()> {
        match session.kind {
            SessionKind::Chat => self.chat_pipe.send(session.id, text),
            SessionKind::Terminal => {
                let bytes = format_terminal_paste(text);
                self.terminal_pipe.write(session.id, &bytes)
            }
        }
    }

    fn submit_comment(
        &self,
        task_id: Id,
        revision: Id,
        comment: PreviewComment,
    ) -> Result<PreviewCommentOutcome> {
        let prompt = format_preview_comment(&comment)?;
        let mut meta = self.meta.lock().expect("preview meta lock never poisoned");
        let preview = meta
            .get_mut(&task_id)
            .ok_or_else(|| RekallError::conflict("The mockup is no longer published."))?;
        let session = self.find_live_session(task_id).ok_or_else(|| {
            RekallError::conflict("No live session is running on this task. Open a chat or terminal session in Rekall first.")
        })?;

        self.send_to_session(&session, &prompt)?;
        if let Some(root) = self.data_root.as_deref() {
            MockupPaths::append_comment(root, preview.project_id, task_id, revision, &comment)?;
        }

        preview.comments_sent += 1;
        self.announce(PreviewStreamAction::Updated, preview, Some(preview.clone()));
        Ok(PreviewCommentOutcome {
            session_id: session.id,
            session_kind: session.kind,
            comments_sent: preview.comments_sent,
        })
    }

    async fn approve(
        &self,
        task_id: Id,
        revision: Id,
        snapshot: MockupSnapshot,
    ) -> Result<MockupApprovalOutcome> {
        let (project_id, task_code, comments_sent) = {
            let meta = self.meta.lock().expect("preview meta lock never poisoned");
            let preview = meta
                .get(&task_id)
                .ok_or_else(|| RekallError::conflict("The mockup is no longer published."))?;
            if preview.revision != revision {
                return Err(RekallError::conflict(
                    "A newer mockup revision is available.",
                ));
            }
            (preview.project_id, preview.task_code.clone(), preview.comments_sent)
        };

        let root = self.data_root()?;
        let approved_path = tokio::task::spawn_blocking(move || {
            MockupPaths::write_approved(&root, project_id, task_id, &snapshot)
        })
        .await
        .map_err(|error| {
            tracing::error!(%error, %task_id, "approved mockup export task failed");
            RekallError::internal(InternalFailure::Io, "Could not save the approved mockup.")
        })??;
        let approved_path_str = approved_path.to_string_lossy().into_owned();

        self.mockup_reviews
            .mark_approved(task_id, revision, approved_path_str.clone())
            .await?;

        if let Some(session) = self.find_live_session(task_id) {
            let message = format_preview_approval(&task_code, revision, &approved_path_str);
            if let Err(error) = self.send_to_session(&session, &message) {
                tracing::warn!(%error, %task_id, session_id = %session.id, "could not deliver mockup approval to live session");
            }
        }

        self.stop_after_approve(task_id).await;
        Ok(MockupApprovalOutcome {
            task_code,
            revision,
            approved_path: approved_path_str,
            comments_sent,
        })
    }

    async fn stop_after_approve(&self, task_id: Id) {
        let removed = {
            let mut listeners = self.listeners.lock().await;
            listeners.as_mut().and_then(|active| active.remove(&task_id))
        };
        if let Some(mut listener) = removed {
            listener.stop_listener();
            let session = self
                .meta
                .lock()
                .expect("preview meta lock never poisoned")
                .remove(&task_id);
            if let Some(session) = session {
                self.announce(PreviewStreamAction::Stopped, &session, None);
            }
            // Wait for graceful shutdown off the request task so the HTTP 200 response can flush.
            tokio::spawn(listener.shutdown());
        }
    }

    fn announce(
        &self,
        action: PreviewStreamAction,
        session: &PreviewSession,
        preview: Option<PreviewSession>,
    ) {
        self.events.publish(PreviewSessionStreamEvent {
            action,
            task_id: session.task_id,
            project_id: session.project_id,
            preview,
        });
    }

    fn revise(&self, task_id: Id, revision: Id) -> PreviewSession {
        let mut meta = self.meta.lock().expect("preview meta lock never poisoned");
        let session = meta
            .get_mut(&task_id)
            .expect("an active listener has preview metadata");
        session.revision = revision;
        self.announce(PreviewStreamAction::Updated, session, Some(session.clone()));
        session.clone()
    }
}

impl LocalPreviewHost {
    pub fn new(
        sessions: Arc<dyn TerminalHost>,
        chat_pipe: Arc<dyn ChatPipe>,
        terminal_pipe: Arc<dyn TerminalPipe>,
        mockup_reviews: MockupReviewService,
        events: EventBus,
        clock: Clock,
        data_root: Option<PathBuf>,
    ) -> Self {
        Self {
            core: Arc::new(PreviewCore {
                sessions,
                chat_pipe,
                terminal_pipe,
                mockup_reviews,
                events,
                data_root,
                meta: Mutex::new(HashMap::new()),
                listeners: tokio::sync::Mutex::new(Some(HashMap::new())),
            }),
            clock,
        }
    }

    pub async fn shutdown(&self) {
        let mut listeners = self.core.listeners.lock().await;
        let Some(active) = listeners.take() else {
            return;
        };
        let mut stopped: Vec<_> = active.into_values().collect();
        for listener in &mut stopped {
            listener.stop_listener();
        }
        self.core
            .meta
            .lock()
            .expect("preview meta lock never poisoned")
            .clear();
        for listener in stopped {
            listener.shutdown().await;
        }
    }

    async fn load_draft(&self, project_id: Id, task_id: Id) -> Result<MockupSnapshot> {
        let root = self.core.data_root()?;
        tokio::task::spawn_blocking(move || {
            MockupPaths::prepare(&root, project_id, task_id)?.load()
        })
        .await
        .map_err(|error| {
            tracing::error!(%error, "mockup draft could not be loaded");
            RekallError::internal(InternalFailure::Io, "Could not load the mockup draft.")
        })?
    }

    async fn open(
        &self,
        task_id: Id,
        project_id: Id,
        task_code: String,
        snapshot: MockupSnapshot,
    ) -> Result<(MockupServer, PreviewSession)> {
        let bridge = Arc::new(TaskMockupBridge {
            task_id,
            task_code: task_code.clone(),
            core: Arc::downgrade(&self.core),
        });
        let listener = MockupServer::start(snapshot, bridge).await?;
        let session = PreviewSession {
            id: Id::random(),
            task_id,
            project_id,
            task_code,
            browser_url: listener.browser_url().to_owned(),
            revision: listener.revision()?,
            started_at: (self.clock)(),
            comments_sent: 0,
        };
        let mut meta = self
            .core
            .meta
            .lock()
            .expect("preview meta lock never poisoned");
        meta.insert(task_id, session.clone());
        self.core.announce(
            PreviewStreamAction::Started,
            &session,
            Some(session.clone()),
        );
        Ok((listener, session))
    }
}

#[async_trait]
impl PreviewHost for LocalPreviewHost {
    async fn prepare(&self, project_id: Id, task_id: Id) -> Result<PreviewPaths> {
        let paths = MockupPaths::prepare(&self.core.data_root()?, project_id, task_id)?;
        Ok(PreviewPaths {
            draft: paths.draft().to_owned(),
            shared: paths.shared().to_owned(),
        })
    }

    async fn publish(
        &self,
        task_id: Id,
        project_id: Id,
        task_code: String,
    ) -> Result<PreviewSession> {
        let mut listeners = self.core.listeners.lock().await;
        let active = listeners
            .as_mut()
            .ok_or_else(|| RekallError::conflict("Mockup review is shutting down."))?;
        let snapshot = self.load_draft(project_id, task_id).await?;
        if let Some(listener) = active.get(&task_id) {
            return listener.publish_with(snapshot, |revision| self.core.revise(task_id, revision));
        }
        let (listener, session) = self.open(task_id, project_id, task_code, snapshot).await?;
        active.insert(task_id, listener);
        Ok(session)
    }

    async fn stop(&self, task_id: Id) -> Option<PreviewSession> {
        let mut listeners = self.core.listeners.lock().await;
        let mut listener = listeners.as_mut()?.remove(&task_id)?;
        listener.stop_listener();
        let session = self
            .core
            .meta
            .lock()
            .expect("preview meta lock never poisoned")
            .remove(&task_id)?;
        self.core
            .announce(PreviewStreamAction::Stopped, &session, None);
        listener.shutdown().await;
        Some(session)
    }

    fn get(&self, task_id: Id) -> Option<PreviewSession> {
        self.core
            .meta
            .lock()
            .expect("preview meta lock never poisoned")
            .get(&task_id)
            .cloned()
    }

    fn list(&self) -> Vec<PreviewSession> {
        self.core
            .meta
            .lock()
            .expect("preview meta lock never poisoned")
            .values()
            .cloned()
            .collect()
    }
}

/// Wraps multi-line text in DECSET 2004 bracketed paste followed by a single CR so terminals submit it as one message.
fn format_terminal_paste(text: &str) -> Vec<u8> {
    let normalized = text
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .replace(BRACKETED_PASTE_END, "")
        .replace(BRACKETED_PASTE_START, "");
    let mut bytes = Vec::with_capacity(
        BRACKETED_PASTE_START.len() + normalized.len() + BRACKETED_PASTE_END.len() + 1,
    );
    bytes.extend_from_slice(BRACKETED_PASTE_START.as_bytes());
    bytes.extend_from_slice(normalized.as_bytes());
    bytes.extend_from_slice(BRACKETED_PASTE_END.as_bytes());
    bytes.push(b'\r');
    bytes
}

#[cfg(test)]
#[path = "../../tests/unit/preview/local_preview_host_tests.rs"]
mod tests;
