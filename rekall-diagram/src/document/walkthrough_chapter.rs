use serde::{Deserialize, Serialize};

/// One stage of a walkthrough: the messages `#from_message..=#to_message` of the sequence sheet
/// `sheet` (counted from 0), read together under a title and what that stage decides.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WalkthroughChapter {
    pub title: String,
    pub summary: String,
    #[serde(default)]
    pub sheet: usize,
    pub from_message: u32,
    pub to_message: u32,
}
