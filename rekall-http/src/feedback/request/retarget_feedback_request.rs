use rekall_store::FeedbackKind;
use serde::Deserialize;

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct RetargetFeedbackRequest {
    pub kind: Option<FeedbackKind>,
}
