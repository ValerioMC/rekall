use rekall_kernel::Id;
use serde::Serialize;

use crate::claude::ChatSessionState;

/// A chat session changed state. It carries no text of the conversation, so it is safe on the stream.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSessionStreamEvent {
    pub terminal_id: Id,
    pub task_id: Option<Id>,
    pub project_id: Id,
    pub state: ChatSessionState,
    pub awaiting_permission: bool,
}

impl crate::StreamEvent for ChatSessionStreamEvent {
    const FRAME: &'static str = "chat-session";
}

#[cfg(test)]
#[path = "../../../tests/unit/chat/event/chat_session_stream_event_tests.rs"]
mod tests;
