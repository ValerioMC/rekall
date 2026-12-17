use async_trait::async_trait;
use rekall_kernel::{Id, RekallError, Result};

use crate::preview::{PreviewPaths, PreviewSession};

/// Owns mockup listeners and emits an event for each published state change.
#[async_trait]
pub trait PreviewHost: Send + Sync {
    async fn prepare(&self, project_id: Id, task_id: Id) -> Result<PreviewPaths>;

    async fn publish(
        &self,
        task_id: Id,
        project_id: Id,
        task_code: String,
    ) -> Result<PreviewSession>;

    async fn stop(&self, task_id: Id) -> Option<PreviewSession>;

    fn get(&self, task_id: Id) -> Option<PreviewSession>;

    fn list(&self) -> Vec<PreviewSession>;
}

#[derive(Clone, Copy, Debug, Default)]
pub struct UnavailablePreviewHost;

#[async_trait]
impl PreviewHost for UnavailablePreviewHost {
    async fn prepare(&self, _project_id: Id, _task_id: Id) -> Result<PreviewPaths> {
        Err(RekallError::conflict(
            "Live preview is not available in this server instance.",
        ))
    }

    async fn publish(
        &self,
        _task_id: Id,
        _project_id: Id,
        _task_code: String,
    ) -> Result<PreviewSession> {
        Err(RekallError::conflict(
            "Live preview is not available in this server instance.",
        ))
    }

    async fn stop(&self, _task_id: Id) -> Option<PreviewSession> {
        None
    }

    fn get(&self, _task_id: Id) -> Option<PreviewSession> {
        None
    }

    fn list(&self) -> Vec<PreviewSession> {
        Vec::new()
    }
}
