use rekall_console::section::CoordinateCommand;
use serde::Deserialize;

/// A "Where to find it" entry to create or edit. On an edit, a field left out keeps what the entry
/// has, and a blank environment, note or connection clears it.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CoordinateRequest {
    pub section_id: Option<String>,
    pub name: Option<String>,
    pub address: Option<String>,
    pub environment: Option<String>,
    pub note: Option<String>,
    pub project_connection_id: Option<String>,
}

impl From<CoordinateRequest> for CoordinateCommand {
    fn from(request: CoordinateRequest) -> Self {
        Self {
            section_id: request.section_id,
            name: request.name,
            address: request.address,
            environment: request.environment,
            note: request.note,
            project_connection_id: request.project_connection_id,
            source_task_id: None,
        }
    }
}
