use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceOptionsQuery {
    pub provider: Option<String>,
    pub model: Option<String>,
}
