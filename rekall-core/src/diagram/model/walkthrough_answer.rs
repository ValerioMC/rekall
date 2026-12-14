use rekall_kernel::Id;

/// What a session answers about one step of a walkthrough, named `#n` or `s#n`, with the question
/// it was asked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WalkthroughAnswer {
    pub diagram_id: Id,
    pub step: String,
    pub question: String,
    pub answer: String,
}
