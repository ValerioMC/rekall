use serde::Deserialize;

/// A note a person pins on a walkthrough step. On an edit only `body` is read.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct WalkthroughNoteRequest {
    pub sheet: Option<usize>,
    pub message: Option<String>,
    pub body: Option<String>,
}
