use serde::Serialize;

use crate::principle::PrincipleView;

/// A language or one of its frameworks with its principles, as a session reads the library.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedPrincipleSetView {
    pub name: String,
    pub language: Option<String>,
    pub description: Option<String>,
    pub principles: Vec<PrincipleView>,
}
