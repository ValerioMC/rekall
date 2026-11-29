use crate::knowledge::ProposedEdit;

/// One change as a writer sends it: the edit, why it is wanted and the tasks it comes from.
#[derive(Clone, Debug)]
pub struct ProposedChange {
    pub edit: ProposedEdit,
    pub reason: Option<String>,
    pub sources: Vec<String>,
}
