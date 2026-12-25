use serde::{Deserialize, Serialize};

use crate::principle::model::principle_file_entry::PrincipleFileEntry;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleFileOwn {
    pub topic: String,
    pub title: String,
    pub body_markdown: String,
}

impl PrincipleFileOwn {
    pub(in crate::principle) fn entry(&self) -> PrincipleFileEntry<'_> {
        PrincipleFileEntry { topic: &self.topic, title: &self.title, body_markdown: &self.body_markdown }
    }
}
