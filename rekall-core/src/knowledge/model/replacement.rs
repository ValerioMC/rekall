use rekall_kernel::Id;

/// What is about to replace a record's state, as its version records it.
#[derive(Clone, Debug)]
pub struct Replacement {
    pub project_id: Id,
    pub record_id: Id,
    pub why: &'static str,
    /// The codes of the tasks the new state comes from.
    pub sources: Vec<String>,
    /// The accepted change behind it, none for a restore.
    pub change_id: Option<Id>,
}
