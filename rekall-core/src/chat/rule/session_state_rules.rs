use crate::chat::ChatBody;
use crate::claude::ChatSessionState;

/// The state a session moves to when `body` is published. `permissions_pending` is whether any
/// approval still waits once the event has been counted: while one does, the session stays `Waiting`.
pub fn next_state(current: ChatSessionState, body: &ChatBody, permissions_pending: bool) -> ChatSessionState {
    if current == ChatSessionState::Ended {
        return ChatSessionState::Ended;
    }
    match body {
        ChatBody::Ended { .. } => ChatSessionState::Ended,
        ChatBody::TurnFinished { .. } => ChatSessionState::Idle,
        ChatBody::SessionStarted { .. } | ChatBody::CommandOutput { .. } | ChatBody::Notice { .. } => current,
        _ if permissions_pending => ChatSessionState::Waiting,
        _ => ChatSessionState::Working,
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/chat/rule/session_state_rules_tests.rs"]
mod tests;
