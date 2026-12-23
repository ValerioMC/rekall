use rekall_console::principle::PrincipleCommand;
use serde::Deserialize;

/// A principle to create, or to change.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleRequest {
    pub title: Option<String>,
    pub body_markdown: Option<String>,
}

impl From<PrincipleRequest> for PrincipleCommand {
    fn from(request: PrincipleRequest) -> Self {
        Self { title: request.title, body_markdown: request.body_markdown }
    }
}
