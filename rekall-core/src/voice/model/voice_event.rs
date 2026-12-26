use serde::Serialize;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", content = "text", rename_all = "snake_case")]
pub enum VoiceEvent {
    Downloading,
    Listening,
    Provisional(String),
    Final(String),
    Finished,
    Failed(String),
    Speaking,
    Quiet,
}
