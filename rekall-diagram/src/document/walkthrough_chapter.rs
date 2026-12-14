use serde::{Deserialize, Serialize};

use super::{ChapterKind, ChapterVariant, Difference};

/// One stage of a walkthrough: the messages `#from_message..=#to_message` of the sequence sheet
/// `sheet` (counted from 0), read together under a title and what that stage decides. Its
/// `variants` tell one pattern once across several ranges, and `differences` say what sets them apart.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WalkthroughChapter {
    pub title: String,
    pub summary: String,
    #[serde(default)]
    pub sheet: usize,
    pub from_message: u32,
    pub to_message: u32,
    #[serde(default, skip_serializing_if = "ChapterKind::is_story")]
    pub kind: ChapterKind,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub variants: Vec<ChapterVariant>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub differences: Vec<Difference>,
}
