use rekall_kernel::Id;

/// A language or framework to create or to change; on a change a field left out is kept.
#[derive(Clone, Debug, Default)]
pub struct PrincipleSetCommand {
    pub name: Option<String>,
    pub description: Option<String>,
    /// The language a new framework belongs to; a change moves it apart.
    pub parent_id: Option<Id>,
}
