use rekall_console::principle::PrincipleCommand;
use rekall_kernel::Id;
use serde::Deserialize;

/// A principle to create, or to change.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleRequest {
    pub title: Option<String>,
    pub body_markdown: Option<String>,
    pub topic_id: Option<Id>,
    pub set_id: Option<Id>,
}

impl From<PrincipleRequest> for PrincipleCommand {
    fn from(request: PrincipleRequest) -> Self {
        Self { title: request.title, body_markdown: request.body_markdown, topic_id: request.topic_id, set_id: request.set_id }
    }
}
