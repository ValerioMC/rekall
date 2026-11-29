use serde::Serialize;

use crate::knowledge::{PendingChangeView, SettledChangeView};

/// A project's changes: the waiting ones, oldest first, and the decided ones, latest first.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeChangesView {
    pub pending: Vec<PendingChangeView>,
    pub settled: Vec<SettledChangeView>,
}
