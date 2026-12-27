use rekall_kernel::Id;

/// A language or framework to create or to change; on a change a field left out is kept.
#[derive(Clone, Debug, Default)]
pub struct PrincipleSetCommand {
    pub name: Option<String>,
    pub description: Option<String>,
    pub parent_id: Option<Id>,
    pub file_patterns: Option<Vec<String>>,
    pub package_names: Option<Vec<String>>,
}
