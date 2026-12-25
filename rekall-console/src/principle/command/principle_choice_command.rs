use rekall_kernel::Id;

/// The whole of what a project takes from the library: sets adopted whole, single principles, and
/// those left out of an adopted set.
#[derive(Clone, Debug, Default)]
pub struct PrincipleChoiceCommand {
    pub set_ids: Vec<Id>,
    pub principle_ids: Vec<Id>,
    pub left_out_ids: Vec<Id>,
}
