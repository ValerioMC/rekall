use serde::Serialize;

/// What a live chat session is doing, for a console that does not follow its events. `Ended` is final.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ChatSessionState {
    Working,
    Waiting,
    Idle,
    Ended,
}
