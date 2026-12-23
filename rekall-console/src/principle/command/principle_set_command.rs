/// A set to create or to change; on a change a field left out is kept.
#[derive(Clone, Debug, Default)]
pub struct PrincipleSetCommand {
    pub name: Option<String>,
    pub description: Option<String>,
}
