use std::sync::Arc;

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::{repository as repo, task};

use crate::in_read;
use crate::load;
use crate::preview::{MockupReviewService, PreviewHost, PreviewPaths, PreviewSession};
use crate::Ctx;

#[derive(Clone)]
pub struct PreviewService {
    ctx: Ctx,
    host: Arc<dyn PreviewHost>,
    mockup_reviews: MockupReviewService,
}

impl PreviewService {
    pub fn new(ctx: Ctx, host: Arc<dyn PreviewHost>) -> Self {
        let mockup_reviews = MockupReviewService::new(ctx.clone());
        Self { ctx, host, mockup_reviews }
    }

    pub async fn prepare_for_task(
        &self,
        project_label: Option<&str>,
        task_code: &str,
    ) -> Result<PreviewPaths> {
        let task = self.enabled_task(project_label, task_code).await?;
        self.host.prepare(task.project_id, task.id).await
    }

    pub async fn publish_for_task(
        &self,
        project_label: Option<&str>,
        task_code: &str,
    ) -> Result<PreviewSession> {
        let task = self.enabled_task(project_label, task_code).await?;
        let session = self.host.publish(task.id, task.project_id, task.code).await?;
        self.mockup_reviews.mark_waiting(task.id, session.revision).await?;
        Ok(session)
    }

    async fn enabled_task(
        &self,
        project_label: Option<&str>,
        task_code: &str,
    ) -> Result<task::Model> {
        in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_code).await?;
            if task.is_epic() {
                return Err(RekallError::illegal(
                    "Only ordinary tasks can publish a mockup.",
                ));
            }
            let project = load::project_of(tx.db(), &task).await?;
            if !project.live_preview {
                return Err(RekallError::conflict(
                    "Enable mockup review in the project settings first.",
                ));
            }
            Ok(task)
        })
    }

    pub async fn stop(&self, task_id: Id) -> Result<Option<PreviewSession>> {
        in_read!(&self.ctx, |tx| repo::task::require(tx.db(), task_id).await)?;
        Ok(self.host.stop(task_id).await)
    }

    pub async fn stop_for_task(
        &self,
        project_label: Option<&str>,
        task_code: &str,
    ) -> Result<Option<PreviewSession>> {
        let task = in_read!(&self.ctx, |tx| load::resolve_task(
            tx.db(),
            project_label,
            task_code
        )
        .await)?;
        Ok(self.host.stop(task.id).await)
    }

    pub async fn get(&self, task_id: Id) -> Result<Option<PreviewSession>> {
        in_read!(&self.ctx, |tx| repo::task::require(tx.db(), task_id).await)?;
        Ok(self.host.get(task_id))
    }

    pub fn list(&self) -> Vec<PreviewSession> {
        self.host.list()
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/preview/service/preview_service_tests.rs"]
mod tests;
