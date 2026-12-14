use serde::{Deserialize, Serialize};

/// One of several message ranges a chapter tells as one pattern: the k-th message of each variant
/// is the same step in a different branch, such as another data source.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ChapterVariant {
    pub name: String,
    pub from_message: u32,
    pub to_message: u32,
}

impl ChapterVariant {
    pub fn message_count(&self) -> u32 {
        self.to_message.saturating_sub(self.from_message) + 1
    }

    pub fn overlaps(&self, other: &ChapterVariant) -> bool {
        self.from_message <= other.to_message && other.from_message <= self.to_message
    }
}
