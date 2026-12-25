use rekall_console::principle::PrincipleTopicCommand;
use serde::Deserialize;

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleTopicRequest {
    pub name: Option<String>,
    pub hint: Option<String>,
}

impl From<PrincipleTopicRequest> for PrincipleTopicCommand {
    fn from(request: PrincipleTopicRequest) -> Self {
        Self { name: request.name, hint: request.hint }
    }
}
