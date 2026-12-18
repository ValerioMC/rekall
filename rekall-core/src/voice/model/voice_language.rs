use serde::Deserialize;

#[derive(Clone, Copy, Debug, Deserialize)]
pub enum VoiceLanguage {
    #[serde(rename = "it-IT")]
    Italian,
    #[serde(rename = "en-US")]
    English,
}
