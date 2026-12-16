use serde::{Deserialize, Serialize};

use super::PreviewRect;

/// Context captured from the DOM element a user selected in the external preview browser.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewElementContext {
    pub selector: String,
    pub tag: String,
    pub text: Option<String>,
    pub page_url: String,
    pub component_hint: Option<String>,
    pub outer_html_snippet: Option<String>,
    pub rect: Option<PreviewRect>,
}
