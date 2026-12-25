use serde::Deserialize;

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrinciplePlaceRequest {
    pub language: Option<String>,
    pub framework: Option<String>,
    pub topic: Option<String>,
}
