use rekall_core::preview::{PreviewComment, PreviewCommentOutcome, PreviewService};
use rekall_kernel::{Id, Result};

use crate::preview::{PreviewSessionView, StartPreviewCommand, SubmitPreviewCommentCommand};

/// Console-facing facade over `PreviewService`, taking commands and returning views.
#[derive(Clone)]
pub struct PreviewConsoleService {
    previews: PreviewService,
}

impl PreviewConsoleService {
    pub fn new(previews: PreviewService) -> Self {
        Self { previews }
    }

    pub async fn start(&self, task_id: Id, command: StartPreviewCommand) -> Result<PreviewSessionView> {
        self.previews.start(task_id, &command.target_url).await.map(PreviewSessionView::from)
    }

    pub async fn stop(&self, task_id: Id) -> Result<Option<PreviewSessionView>> {
        self.previews.stop(task_id).await.map(|opt| opt.map(PreviewSessionView::from))
    }

    pub fn get(&self, task_id: Id) -> Option<PreviewSessionView> {
        self.previews.get(task_id).map(PreviewSessionView::from)
    }

    pub fn list(&self) -> Vec<PreviewSessionView> {
        self.previews.list().into_iter().map(PreviewSessionView::from).collect()
    }

    pub fn submit_comment(&self, task_id: Id, command: SubmitPreviewCommentCommand) -> Result<PreviewCommentOutcome> {
        self.previews.submit_comment(
            task_id,
            PreviewComment { comment: command.comment, element: command.element },
        )
    }
}
