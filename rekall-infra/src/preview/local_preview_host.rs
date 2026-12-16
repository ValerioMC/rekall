use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use rekall_core::chat::ChatPipe;
use rekall_core::claude::{SessionKind, TerminalHost, TerminalPipe, TerminalView};
use rekall_core::events::EventBus;
use rekall_core::preview::{
    format_preview_comment, PreviewComment, PreviewCommentOutcome, PreviewHost, PreviewSession,
    PreviewSessionStreamEvent, PreviewStreamAction,
};
use rekall_core::Clock;
use rekall_kernel::{Id, RekallError, Result};

use super::proxy_server::{start_proxy, ProxyBridge, ProxyStatus, RunningProxy};

/// Machine-side host for per-task loopback preview proxies and live session comment dispatch.
pub struct LocalPreviewHost {
    core: Arc<PreviewCore>,
    proxies: Mutex<HashMap<Id, RunningProxy>>,
    client: reqwest::Client,
    clock: Clock,
}

struct PreviewCore {
    sessions: Arc<dyn TerminalHost>,
    chat_pipe: Arc<dyn ChatPipe>,
    terminal_pipe: Arc<dyn TerminalPipe>,
    events: EventBus,
    meta: Mutex<HashMap<Id, PreviewSession>>,
}

struct TaskProxyBridge {
    task_id: Id,
    core: Arc<PreviewCore>,
}

impl ProxyBridge for TaskProxyBridge {
    fn status(&self) -> ProxyStatus {
        let meta = self.core.meta.lock().expect("preview meta lock never poisoned");
        let has_live_session = self.core.find_live_session(self.task_id).is_some();
        match meta.get(&self.task_id) {
            Some(session) => ProxyStatus {
                task_code: session.task_code.clone(),
                target_url: session.target_url.clone(),
                comments_sent: session.comments_sent,
                has_live_session,
            },
            None => ProxyStatus {
                task_code: String::new(),
                target_url: String::new(),
                comments_sent: 0,
                has_live_session,
            },
        }
    }

    fn submit_comment(&self, comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        self.core.submit_comment(self.task_id, comment)
    }
}

impl PreviewCore {
    fn find_live_session(&self, task_id: Id) -> Option<TerminalView> {
        self.sessions
            .work_session_for(task_id)
            .or_else(|| self.sessions.list().into_iter().find(|view| view.live && view.task_id == Some(task_id)))
    }

    fn submit_comment(&self, task_id: Id, comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        let prompt = format_preview_comment(&comment)?;
        let session = self.find_live_session(task_id).ok_or_else(|| {
            RekallError::conflict("No live session is running on this task. Open a chat or terminal session in Rekall first.")
        })?;

        match session.kind {
            SessionKind::Chat => self.chat_pipe.send(session.id, &prompt)?,
            SessionKind::Terminal => self.terminal_pipe.write(session.id, format!("{prompt}\r").as_bytes())?,
        }

        let (comments_sent, updated_event) = {
            let mut meta = self.meta.lock().expect("preview meta lock never poisoned");
            if let Some(preview) = meta.get_mut(&task_id) {
                preview.comments_sent += 1;
                let updated = preview.clone();
                (
                    updated.comments_sent,
                    Some(PreviewSessionStreamEvent {
                        action: PreviewStreamAction::Updated,
                        task_id: updated.task_id,
                        project_id: updated.project_id,
                        preview: Some(updated),
                    }),
                )
            } else {
                (0, None)
            }
        };

        if let Some(event) = updated_event {
            self.events.publish(event);
        }

        Ok(PreviewCommentOutcome {
            session_id: session.id,
            session_kind: session.kind,
            comments_sent,
        })
    }
}

impl LocalPreviewHost {
    pub fn new(
        sessions: Arc<dyn TerminalHost>,
        chat_pipe: Arc<dyn ChatPipe>,
        terminal_pipe: Arc<dyn TerminalPipe>,
        events: EventBus,
        clock: Clock,
    ) -> Self {
        let client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("preview reqwest client configuration is valid");
        Self {
            core: Arc::new(PreviewCore {
                sessions,
                chat_pipe,
                terminal_pipe,
                events,
                meta: Mutex::new(HashMap::new()),
            }),
            proxies: Mutex::new(HashMap::new()),
            client,
            clock,
        }
    }

    /// Stops every active preview proxy listener cleanly on server shutdown.
    pub async fn shutdown(&self) {
        let drained: Vec<RunningProxy> = {
            let mut proxies = self.proxies.lock().expect("preview proxies lock never poisoned");
            proxies.drain().map(|(_, proxy)| proxy).collect()
        };
        {
            let mut meta = self.core.meta.lock().expect("preview meta lock never poisoned");
            meta.clear();
        }
        for proxy in drained {
            proxy.shutdown().await;
        }
    }
}

#[async_trait]
impl PreviewHost for LocalPreviewHost {
    async fn start(
        &self,
        task_id: Id,
        project_id: Id,
        task_code: String,
        target_url: String,
    ) -> Result<PreviewSession> {
        let existing_to_stop = {
            let mut proxies = self.proxies.lock().expect("preview proxies lock never poisoned");
            match proxies.get(&task_id) {
                Some(running) if running.target_url == target_url => {
                    let meta = self.core.meta.lock().expect("preview meta lock never poisoned");
                    if let Some(session) = meta.get(&task_id) {
                        return Ok(session.clone());
                    }
                    proxies.remove(&task_id)
                }
                Some(_) => proxies.remove(&task_id),
                None => None,
            }
        };

        if let Some(old) = existing_to_stop {
            old.shutdown().await;
        }

        let bridge = Arc::new(TaskProxyBridge { task_id, core: self.core.clone() });
        let running = start_proxy(&target_url, self.client.clone(), bridge).await?;
        let session = PreviewSession {
            id: Id::random(),
            task_id,
            project_id,
            task_code,
            target_url,
            proxy_url: running.proxy_url.clone(),
            started_at: (self.clock)(),
            comments_sent: 0,
        };

        let replaced = {
            let mut proxies = self.proxies.lock().expect("preview proxies lock never poisoned");
            let old = proxies.insert(task_id, running);
            let mut meta = self.core.meta.lock().expect("preview meta lock never poisoned");
            meta.insert(task_id, session.clone());
            old
        };
        if let Some(old) = replaced {
            old.shutdown().await;
        }

        Ok(session)
    }

    async fn stop(&self, task_id: Id) -> Option<PreviewSession> {
        let proxy = {
            let mut proxies = self.proxies.lock().expect("preview proxies lock never poisoned");
            proxies.remove(&task_id)
        };
        let session = {
            let mut meta = self.core.meta.lock().expect("preview meta lock never poisoned");
            meta.remove(&task_id)
        };
        if let Some(proxy) = proxy {
            proxy.shutdown().await;
        }
        session
    }

    fn get(&self, task_id: Id) -> Option<PreviewSession> {
        self.core.meta.lock().expect("preview meta lock never poisoned").get(&task_id).cloned()
    }

    fn list(&self) -> Vec<PreviewSession> {
        self.core.meta.lock().expect("preview meta lock never poisoned").values().cloned().collect()
    }

    fn submit_comment(&self, task_id: Id, comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        self.core.submit_comment(task_id, comment)
    }
}
