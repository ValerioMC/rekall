use rekall_store::TaskStepState;

/// A step as a writer of knowledge reads it: its number on the checklist, where it stands and its
/// whole guide and detail, finished or not.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SourceStepView {
    pub number: i32,
    pub title: String,
    pub state: TaskStepState,
    pub guide_markdown: Option<String>,
    pub body_markdown: Option<String>,
}
