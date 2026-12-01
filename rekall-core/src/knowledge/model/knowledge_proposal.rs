use crate::knowledge::ProposedChange;

/// One call of a writer: its changes, the codes of the tasks it has read, whether a change may
/// take the place of one already waiting on the same record, and whether the call is a restructure,
/// whose changes are then kept together as one run.
#[derive(Clone, Debug, Default)]
pub struct KnowledgeProposal {
    pub changes: Vec<ProposedChange>,
    pub covered: Vec<String>,
    pub replace: bool,
    pub restructure: bool,
}
