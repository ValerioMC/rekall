use crate::principle::PrincipleHome;

/// One principle a session sends to be written.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PrincipleDraft {
    pub home: PrincipleHome,
    pub topic: String,
    pub title: String,
    pub body_markdown: String,
    /// Rewrite the principle already under that title instead of refusing.
    pub replace: bool,
}
