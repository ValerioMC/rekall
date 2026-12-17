use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use async_trait::async_trait;
use rekall_kernel::{Id, Instant, Result};

use crate::preview::{PreviewHost, PreviewPaths, PreviewSession};

#[derive(Default)]
pub struct InMemoryPreviewHost {
    sessions: Mutex<HashMap<Id, PreviewSession>>,
}

#[async_trait]
impl PreviewHost for InMemoryPreviewHost {
    async fn prepare(&self, project_id: Id, task_id: Id) -> Result<PreviewPaths> {
        let project = PathBuf::from("/previews").join(project_id.to_string());
        Ok(PreviewPaths {
            draft: project
                .join("tasks")
                .join(task_id.to_string())
                .join("draft"),
            shared: project.join("shared"),
        })
    }

    async fn publish(
        &self,
        task_id: Id,
        project_id: Id,
        task_code: String,
    ) -> Result<PreviewSession> {
        let mut sessions = self
            .sessions
            .lock()
            .expect("preview sessions lock never poisoned");
        let session = sessions.entry(task_id).or_insert_with(|| PreviewSession {
            id: Id::random(),
            task_id,
            project_id,
            task_code,
            browser_url: "http://127.0.0.1:49152".into(),
            revision: Id::random(),
            started_at: Instant::now(),
            comments_sent: 0,
        });
        session.revision = Id::random();
        Ok(session.clone())
    }

    async fn stop(&self, task_id: Id) -> Option<PreviewSession> {
        self.sessions
            .lock()
            .expect("preview sessions lock never poisoned")
            .remove(&task_id)
    }

    fn get(&self, task_id: Id) -> Option<PreviewSession> {
        self.sessions
            .lock()
            .expect("preview sessions lock never poisoned")
            .get(&task_id)
            .cloned()
    }

    fn list(&self) -> Vec<PreviewSession> {
        self.sessions
            .lock()
            .expect("preview sessions lock never poisoned")
            .values()
            .cloned()
            .collect()
    }
}
