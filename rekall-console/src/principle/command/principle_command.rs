use rekall_kernel::Id;

/// A principle to create or to change; on a change a field left out is kept.
#[derive(Clone, Debug, Default)]
pub struct PrincipleCommand {
    pub title: Option<String>,
    pub body_markdown: Option<String>,
    pub topic_id: Option<Id>,
    /// The language or framework a change moves the principle to; a creation names it apart.
    pub set_id: Option<Id>,
}
