use rekall_console::principle::PrincipleSetCommand;
use serde::Deserialize;

/// A set to create, or to change.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleSetRequest {
    pub name: Option<String>,
    pub description: Option<String>,
}

impl From<PrincipleSetRequest> for PrincipleSetCommand {
    fn from(request: PrincipleSetRequest) -> Self {
        Self { name: request.name, description: request.description }
    }
}
