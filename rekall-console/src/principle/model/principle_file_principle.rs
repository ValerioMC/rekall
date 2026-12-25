use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleFilePrinciple {
    pub topic: String,
    pub title: String,
    pub body_markdown: String,
    pub left_out: bool,
}
