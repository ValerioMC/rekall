use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartVoiceSessionRequest {
    pub provider: Option<String>,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub language: Option<String>,
}
