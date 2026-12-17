use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use rekall_core::chat::ChatPipe;
use rekall_core::claude::{SessionKind, TerminalHost, TerminalPipe, TerminalView};
use rekall_core::events::EventBus;
use rekall_core::preview::{
    format_preview_comment, PreviewComment, PreviewCommentOutcome, PreviewHost, PreviewPaths,
    PreviewSession, PreviewSessionStreamEvent, PreviewStreamAction,
};
use rekall_core::Clock;
use rekall_kernel::{Id, InternalFailure, RekallError, Result};

use super::{MockupBridge, MockupPaths, MockupServer, MockupSessionStatus, MockupSnapshot};

pub struct LocalPreviewHost {
    core: Arc<PreviewCore>,
    listeners: tokio::sync::Mutex<Option<HashMap<Id, MockupServer>>>,
    data_root: Option<PathBuf>,
    clock: Clock,
}

struct PreviewCore {
    sessions: Arc<dyn TerminalHost>,
    chat_pipe: Arc<dyn ChatPipe>,
    terminal_pipe: Arc<dyn TerminalPipe>,
    events: EventBus,
    meta: Mutex<HashMap<Id, PreviewSession>>,
}

struct TaskMockupBridge {
    task_id: Id,
    task_code: String,
    core: Arc<PreviewCore>,
}

impl MockupBridge for TaskMockupBridge {
    fn status(&self) -> MockupSessionStatus {
        let meta = self
            .core
            .meta
            .lock()
            .expect("preview meta lock never poisoned");
        MockupSessionStatus {
            task_code: self.task_code.clone(),
            comments_sent: meta
                .get(&self.task_id)
                .map_or(0, |session| session.comments_sent),
            has_live_session: self.core.find_live_session(self.task_id).is_some(),
        }
    }

    fn submit_comment(&self, comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        self.core.submit_comment(self.task_id, comment)
    }
}

impl PreviewCore {
    fn find_live_session(&self, task_id: Id) -> Option<TerminalView> {
        self.sessions.work_session_for(task_id).or_else(|| {
            self.sessions
                .list()
                .into_iter()
                .find(|view| view.live && view.task_id == Some(task_id))
        })
    }

    fn submit_comment(
        &self,
        task_id: Id,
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

        match session.kind {
            SessionKind::Chat => self.chat_pipe.send(session.id, &prompt)?,
            SessionKind::Terminal => self
                .terminal_pipe
                .write(session.id, format!("{prompt}\r").as_bytes())?,
        }

        preview.comments_sent += 1;
        self.announce(PreviewStreamAction::Updated, preview, Some(preview.clone()));
        Ok(PreviewCommentOutcome {
            session_id: session.id,
            session_kind: session.kind,
            comments_sent: preview.comments_sent,
        })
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
        events: EventBus,
        clock: Clock,
        data_root: Option<PathBuf>,
    ) -> Self {
        Self {
            core: Arc::new(PreviewCore {
                sessions,
                chat_pipe,
                terminal_pipe,
                events,
                meta: Mutex::new(HashMap::new()),
            }),
            listeners: tokio::sync::Mutex::new(Some(HashMap::new())),
            data_root,
            clock,
        }
    }

    pub async fn shutdown(&self) {
        let mut listeners = self.listeners.lock().await;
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

    fn data_root(&self) -> Result<PathBuf> {
        self.data_root
            .clone()
            .ok_or_else(|| RekallError::conflict("Mockup review requires a data directory."))
    }

    async fn load_draft(&self, project_id: Id, task_id: Id) -> Result<MockupSnapshot> {
        let root = self.data_root()?;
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
            core: self.core.clone(),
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
        let paths = MockupPaths::prepare(&self.data_root()?, project_id, task_id)?;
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
        let mut listeners = self.listeners.lock().await;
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
        let mut listeners = self.listeners.lock().await;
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
