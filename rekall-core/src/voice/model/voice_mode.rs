use serde::{Deserialize, Serialize};

/// How audio reaches transcription for a given provider.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum VoiceMode {
    DirectAudio,
    LocalAsrWithRefinement,
}
