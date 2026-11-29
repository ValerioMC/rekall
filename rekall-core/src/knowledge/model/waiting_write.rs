use crate::knowledge::RecordedChange;

/// A direct write that was kept as a change instead, on the project it would have landed on.
#[derive(Clone, Debug)]
pub struct WaitingWrite {
    pub project_anchor: String,
    pub recorded: RecordedChange,
}
