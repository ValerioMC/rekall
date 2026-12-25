use crate::principle::PrincipleWrittenHome;

/// What a session's write did.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PrincipleWritten {
    pub title: String,
    pub topic: String,
    pub home: PrincipleWrittenHome,
    pub replaced: bool,
    pub body_characters: usize,
}
