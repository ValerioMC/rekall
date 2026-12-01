use serde::Serialize;

/// Where a change stands for a person. Only a restructure's accepted changes are on trial, kept or
/// reverted; any other accepted change is simply accepted.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum KnowledgeChangeStatus {
    Waiting,
    OnTrial,
    Kept,
    Reverted,
    Accepted,
    Rejected,
}
