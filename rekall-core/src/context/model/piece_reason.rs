use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PieceReason {
    Always,
    #[serde(rename_all = "camelCase")]
    NamedByStep { number: usize, title: String, other_steps: usize },
    NamedByTask,
    AutoCommitOff,
    NotNamed,
}
