use super::*;
use crate::DomainEvent;

#[test]
fn the_frame_carries_ids_and_state_and_no_conversation() {
    let terminal_id = Id::random();
    let project_id = Id::random();
    let event = ChatSessionStreamEvent { terminal_id, task_id: None, project_id, state: ChatSessionState::Waiting, awaiting_permission: true };

    assert_eq!(event.name(), "chat-session");
    assert_eq!(
        event.payload(),
        serde_json::json!({
            "terminalId": terminal_id.to_string(),
            "taskId": null,
            "projectId": project_id.to_string(),
            "state": "waiting",
            "awaitingPermission": true,
        })
    );
}
