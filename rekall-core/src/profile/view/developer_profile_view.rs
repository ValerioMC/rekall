use rekall_store::developer_profile;
use serde::Serialize;

/// The saved profile, every field empty until a person first saves one.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeveloperProfileView {
    pub role: String,
    pub familiar_with: String,
    pub learning: String,
    pub preferences: String,
}

impl DeveloperProfileView {
    pub fn is_empty(&self) -> bool {
        [&self.role, &self.familiar_with, &self.learning, &self.preferences].iter().all(|field| field.is_empty())
    }
}

impl From<developer_profile::Model> for DeveloperProfileView {
    fn from(row: developer_profile::Model) -> Self {
        Self { role: row.role, familiar_with: row.familiar_with, learning: row.learning, preferences: row.preferences }
    }
}
