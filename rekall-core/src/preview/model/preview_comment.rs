use serde::{Deserialize, Serialize};

use super::PreviewElementContext;

/// One interactive edit comment sent from the external preview browser for a selected element.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewComment {
    pub comment: String,
    pub element: PreviewElementContext,
}
