use rekall_core::preview::PreviewService;
use rekall_kernel::{Id, Result};

use crate::preview::PreviewSessionView;

/// Console-facing facade over `PreviewService`, taking commands and returning views.
#[derive(Clone)]
pub struct PreviewConsoleService {
    previews: PreviewService,
}

impl PreviewConsoleService {
    pub fn new(previews: PreviewService) -> Self {
        Self { previews }
    }

    pub async fn stop(&self, task_id: Id) -> Result<Option<PreviewSessionView>> {
        self.previews.stop(task_id).await.map(|opt| opt.map(PreviewSessionView::from))
    }

    pub async fn get(&self, task_id: Id) -> Result<Option<PreviewSessionView>> {
        Ok(self.previews.get(task_id).await?.map(PreviewSessionView::from))
    }

    pub fn list(&self) -> Vec<PreviewSessionView> {
        self.previews.list().into_iter().map(PreviewSessionView::from).collect()
    }
}
