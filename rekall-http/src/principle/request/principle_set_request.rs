use rekall_console::principle::PrincipleSetCommand;
use rekall_kernel::Id;
use serde::Deserialize;

/// A language or framework to create, or to change.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleSetRequest {
    pub name: Option<String>,
    pub description: Option<String>,
    pub parent_id: Option<Id>,
    pub file_patterns: Option<Vec<String>>,
    pub package_names: Option<Vec<String>>,
}

impl From<PrincipleSetRequest> for PrincipleSetCommand {
    fn from(request: PrincipleSetRequest) -> Self {
        Self {
            name: request.name,
            description: request.description,
            parent_id: request.parent_id,
            file_patterns: request.file_patterns,
            package_names: request.package_names,
        }
    }
}
