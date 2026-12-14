use serde::{Deserialize, Serialize};

/// Whether a chapter tells the success path or plays what goes wrong after it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub enum ChapterKind {
    #[default]
    Story,
    Failure,
}

impl ChapterKind {
    pub fn is_story(&self) -> bool {
        *self == ChapterKind::Story
    }
}
