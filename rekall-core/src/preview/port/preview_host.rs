use async_trait::async_trait;
use rekall_kernel::{Id, RekallError, Result};

use crate::preview::{PreviewComment, PreviewCommentOutcome, PreviewSession};

/// Machine-side host for per-task loopback preview proxies and comment dispatch.
#[async_trait]
pub trait PreviewHost: Send + Sync {
    async fn start(&self, task_id: Id, project_id: Id, task_code: String, target_url: String) -> Result<PreviewSession>;

    async fn stop(&self, task_id: Id) -> Option<PreviewSession>;

    fn get(&self, task_id: Id) -> Option<PreviewSession>;

    fn list(&self) -> Vec<PreviewSession>;

    fn submit_comment(&self, task_id: Id, comment: PreviewComment) -> Result<PreviewCommentOutcome>;
}

/// Default port stub used when no preview proxy host is configured on `Services`.
#[derive(Clone, Copy, Debug, Default)]
pub struct UnavailablePreviewHost;

#[async_trait]
impl PreviewHost for UnavailablePreviewHost {
    async fn start(&self, _task_id: Id, _project_id: Id, _task_code: String, _target_url: String) -> Result<PreviewSession> {
        Err(RekallError::conflict("Live preview is not available in this server instance."))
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

    fn submit_comment(&self, _task_id: Id, _comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        Err(RekallError::conflict("Live preview is not available in this server instance."))
    }
}
