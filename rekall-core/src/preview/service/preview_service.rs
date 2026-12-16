use std::sync::Arc;

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;

use crate::in_read;
use crate::load;
use crate::preview::{
    format_preview_comment, validate_target_url, PreviewComment, PreviewCommentOutcome, PreviewHost, PreviewSession,
    PreviewSessionStreamEvent, PreviewStreamAction,
};
use crate::Ctx;

/// Coordinates live external-browser previews across tasks, validating URLs and comments and
/// announcing lifecycle changes on the event bus.
#[derive(Clone)]
pub struct PreviewService {
    ctx: Ctx,
    host: Arc<dyn PreviewHost>,
}

impl PreviewService {
    pub fn new(ctx: Ctx, host: Arc<dyn PreviewHost>) -> Self {
        Self { ctx, host }
    }

    pub async fn start(&self, task_id: Id, target_url: &str) -> Result<PreviewSession> {
        let target_url = validate_target_url(target_url)?;
        let (project_id, task_code) = in_read!(&self.ctx, |tx| {
            let task = repo::task::require(tx.db(), task_id).await?;
            Ok::<_, RekallError>((task.project_id, task.code))
        })?;
        let session = self.host.start(task_id, project_id, task_code, target_url).await?;
        self.ctx.events.publish(PreviewSessionStreamEvent {
            action: PreviewStreamAction::Started,
            task_id: session.task_id,
            project_id: session.project_id,
            preview: Some(session.clone()),
        });
        Ok(session)
    }

    pub async fn start_for_task(&self, project_label: Option<&str>, task_code: &str, target_url: &str) -> Result<PreviewSession> {
        let task_id = in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_code).await?;
            Ok::<_, RekallError>(task.id)
        })?;
        self.start(task_id, target_url).await
    }

    pub async fn stop(&self, task_id: Id) -> Result<Option<PreviewSession>> {
        let stopped = self.host.stop(task_id).await;
        if let Some(ref session) = stopped {
            self.ctx.events.publish(PreviewSessionStreamEvent {
                action: PreviewStreamAction::Stopped,
                task_id: session.task_id,
                project_id: session.project_id,
                preview: None,
            });
        }
        Ok(stopped)
    }

    pub async fn stop_for_task(&self, project_label: Option<&str>, task_code: &str) -> Result<Option<PreviewSession>> {
        let task_id = in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_code).await?;
            Ok::<_, RekallError>(task.id)
        })?;
        self.stop(task_id).await
    }

    pub fn get(&self, task_id: Id) -> Option<PreviewSession> {
        self.host.get(task_id)
    }

    pub fn list(&self) -> Vec<PreviewSession> {
        self.host.list()
    }

    pub fn submit_comment(&self, task_id: Id, comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        let _ = format_preview_comment(&comment)?;
        let outcome = self.host.submit_comment(task_id, comment)?;
        if let Some(session) = self.host.get(task_id) {
            self.ctx.events.publish(PreviewSessionStreamEvent {
                action: PreviewStreamAction::Updated,
                task_id: session.task_id,
                project_id: session.project_id,
                preview: Some(session),
            });
        }
        Ok(outcome)
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/preview/service/preview_service_tests.rs"]
mod tests;
