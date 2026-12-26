use serde::Serialize;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", content = "text", rename_all = "snake_case")]
pub enum SpeechEvent {
    Started,
    Finished,
    Silenced,
    Failed(String),
}

#[cfg(test)]
#[path = "../../../tests/unit/voice/model/speech_event_tests.rs"]
mod tests;
