use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleFileOwn {
    pub topic: String,
    pub title: String,
    pub body_markdown: String,
}
