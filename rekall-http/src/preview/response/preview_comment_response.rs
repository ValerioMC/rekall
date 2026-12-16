use rekall_core::claude::SessionKind;
use rekall_core::preview::PreviewCommentOutcome;
use rekall_kernel::Id;
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewCommentResponse {
    pub session_id: Id,
    pub session_kind: SessionKind,
    pub comments_sent: u64,
}

impl From<PreviewCommentOutcome> for PreviewCommentResponse {
    fn from(outcome: PreviewCommentOutcome) -> Self {
        Self {
            session_id: outcome.session_id,
            session_kind: outcome.session_kind,
            comments_sent: outcome.comments_sent,
        }
    }
}
