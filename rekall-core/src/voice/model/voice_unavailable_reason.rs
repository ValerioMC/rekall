use serde::{Deserialize, Serialize};

/// Distinguishes provider account/CLI absence from missing local ASR prerequisites.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum VoiceUnavailableReason {
    AccountUnavailable,
    LocalPrerequisiteMissing,
}
