use rekall_kernel::Id;

/// The whole of what a project takes from the library: sets adopted whole and single principles.
#[derive(Clone, Debug, Default)]
pub struct PrincipleChoiceCommand {
    pub set_ids: Vec<Id>,
    pub principle_ids: Vec<Id>,
}
