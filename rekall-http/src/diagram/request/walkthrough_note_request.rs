use serde::Deserialize;

/// A note a person pins on a walkthrough step, named `#n` or `s#n`. On an edit only `body` is read.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct WalkthroughNoteRequest {
    pub step: Option<String>,
    pub body: Option<String>,
}
