use serde::Deserialize;

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(default)]
pub struct PrincipleImportPreviewRequest {
    pub file: Option<String>,
}
