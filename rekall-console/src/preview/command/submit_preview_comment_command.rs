use rekall_core::preview::PreviewElementContext;

/// Command to dispatch one interactive browser element comment to a task's live session.
#[derive(Clone, Debug)]
pub struct SubmitPreviewCommentCommand {
    pub comment: String,
    pub element: PreviewElementContext,
}
