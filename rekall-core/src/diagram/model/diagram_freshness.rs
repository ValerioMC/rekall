use serde::Serialize;

/// How a diagram's code links stand against the project folder today. `Unverified` when there is
/// no folder to read, or no recorded commit to measure from and nothing on disk is wrong.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DiagramFreshness {
    Fresh,
    Drifted,
    Unverified,
}
