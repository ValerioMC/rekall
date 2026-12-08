use rekall_core::profile::DeveloperProfileChange;
use serde::Deserialize;

/// The profile as the form saves it; a field left out is saved empty.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DeveloperProfileRequest {
    pub role: Option<String>,
    pub familiar_with: Option<String>,
    pub learning: Option<String>,
    pub preferences: Option<String>,
}

impl From<DeveloperProfileRequest> for DeveloperProfileChange {
    fn from(request: DeveloperProfileRequest) -> Self {
        Self { role: request.role, familiar_with: request.familiar_with, learning: request.learning, preferences: request.preferences }
    }
}
