use sea_orm::FromJsonQueryResult;
use serde::{Deserialize, Serialize};

/// The codes of the tasks a change came from, each once, in the order they were first named.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, FromJsonQueryResult)]
pub struct SourceTasks(pub Vec<String>);

impl SourceTasks {
    /// These codes followed by those of `others` not yet among them.
    pub fn joined(mut self, others: impl IntoIterator<Item = String>) -> Self {
        for code in others {
            if !self.0.contains(&code) {
                self.0.push(code);
            }
        }
        self
    }
}
