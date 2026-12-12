use super::*;
use crate::chat::{ToolInput, TurnOutcome, TurnUsage};

fn user_message() -> ChatBody {
    ChatBody::UserMessage { text: "go".into() }
}

fn assistant_text() -> ChatBody {
    ChatBody::AssistantText { message_id: "m1".into(), text: "hello".into(), complete: false, parent_tool_use_id: None }
}

fn assistant_thinking() -> ChatBody {
    ChatBody::AssistantThinking { message_id: "m1".into(), text: "hm".into(), complete: false, parent_tool_use_id: None }
}

fn tool_use() -> ChatBody {
    ChatBody::ToolUse {
        tool_use_id: "t1".into(),
        name: "Read".into(),
        input: ToolInput::Read { file_path: "a.rs".into() },
        parent_tool_use_id: None,
    }
}

fn permission_requested() -> ChatBody {
    ChatBody::PermissionRequested {
        request_id: "r1".into(),
        tool_use_id: "t1".into(),
        name: "Bash".into(),
        input: ToolInput::Bash { command: "ls".into(), description: None },
    }
}

fn permission_resolved() -> ChatBody {
    ChatBody::PermissionResolved { request_id: "r1".into(), allowed: true }
}

fn turn_finished() -> ChatBody {
    ChatBody::TurnFinished {
        usage: TurnUsage::default(),
        duration_ms: 10,
        outcome: TurnOutcome::Completed,
        cost_usd: None,
        context: None,
    }
}

fn ended() -> ChatBody {
    ChatBody::Ended { exit_code: 0, detail: "done".into() }
}

#[test]
fn a_message_or_any_model_activity_starts_working() {
    for body in [user_message(), assistant_text(), assistant_thinking(), tool_use()] {
        assert_eq!(next_state(ChatSessionState::Idle, &body, false), ChatSessionState::Working);
    }
}

#[test]
fn a_permission_request_waits() {
    assert_eq!(next_state(ChatSessionState::Working, &permission_requested(), true), ChatSessionState::Waiting);
}

#[test]
fn activity_while_a_prompt_waits_stays_waiting() {
    assert_eq!(next_state(ChatSessionState::Waiting, &assistant_text(), true), ChatSessionState::Waiting);
}

#[test]
fn answering_the_last_pending_prompt_returns_to_working() {
    assert_eq!(next_state(ChatSessionState::Waiting, &permission_resolved(), false), ChatSessionState::Working);
}

#[test]
fn answering_one_of_two_pending_prompts_stays_waiting() {
    assert_eq!(next_state(ChatSessionState::Waiting, &permission_resolved(), true), ChatSessionState::Waiting);
}

#[test]
fn a_finished_turn_goes_idle() {
    assert_eq!(next_state(ChatSessionState::Working, &turn_finished(), false), ChatSessionState::Idle);
}

#[test]
fn a_chat_that_ended_is_ended() {
    assert_eq!(next_state(ChatSessionState::Working, &ended(), false), ChatSessionState::Ended);
}

#[test]
fn nothing_leaves_ended() {
    for body in [user_message(), assistant_text(), permission_requested(), permission_resolved(), turn_finished()] {
        assert_eq!(next_state(ChatSessionState::Ended, &body, false), ChatSessionState::Ended);
    }
}

#[test]
fn a_notice_does_not_change_the_state() {
    let notice = ChatBody::notice(crate::chat::NoticeKind::Warning, "slow");

    assert_eq!(next_state(ChatSessionState::Idle, &notice, false), ChatSessionState::Idle);
    assert_eq!(next_state(ChatSessionState::Waiting, &notice, true), ChatSessionState::Waiting);
}
