use rekall_kernel::Id;

/// What a session answers about one step of a walkthrough, with the question it was asked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WalkthroughAnswer {
    pub diagram_id: Id,
    pub sheet: usize,
    pub message: String,
    pub question: String,
    pub answer: String,
}
