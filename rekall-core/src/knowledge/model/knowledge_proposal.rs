use crate::knowledge::ProposedChange;

/// One call of a writer: its changes, the codes of the tasks it has read, and whether a change may
/// take the place of one already waiting on the same record.
#[derive(Clone, Debug, Default)]
pub struct KnowledgeProposal {
    pub changes: Vec<ProposedChange>,
    pub covered: Vec<String>,
    pub replace: bool,
}
