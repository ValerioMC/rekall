use serde::{Deserialize, Serialize};

/// Status of the local `whisper-cli` engine and model under `<rekall-home>/voice/`.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LocalAsrStatus {
    pub binary_found: bool,
    pub model_name: Option<String>,
    pub expected_model_dir: String,
    pub install_hint: String,
}
