use std::collections::HashMap;
use std::path::Path;

use rekall_core::chat::{ChatSessionStreamEvent, ToolInput, TurnOutcome, TurnUsage};
use rekall_core::claude::TerminalLaunch;
use tempfile::TempDir;
use tokio::sync::broadcast::Receiver;

use super::super::chat_command::chat_command;
use super::super::chat_process::spawn_chat_process;
use super::*;

const FAKE_CLAUDE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/fake_claude.sh");

struct Watched {
    session: ChatSession,
    frames: Receiver<rekall_core::PublishedEvent>,
    _folder: TempDir,
}

fn watched_session() -> Watched {
    let folder = tempfile::tempdir().expect("a temporary folder");
    let fixture = folder.path().join("replay.jsonl");
    std::fs::write(&fixture, "").expect("the fixture is written");
    let environment = HashMap::from([
        ("PATH".to_string(), "/usr/bin:/bin".to_string()),
        ("FAKE_CLAUDE_FIXTURE".to_string(), fixture.to_string_lossy().into_owned()),
        ("FAKE_CLAUDE_RECEIVED".to_string(), folder.path().join("received.txt").to_string_lossy().into_owned()),
    ]);
    let command = chat_command(Path::new(FAKE_CLAUDE), &SessionOptions::chosen(true, None, None), environment, folder.path());
    let (process, _events) = spawn_chat_process(Id::random(), command, "go").expect("the fake claude starts");
    let launch = TerminalLaunch {
        project_id: Id::random(),
        task_id: Some(Id::random()),
        anchors: "task:VG-1".into(),
        working_dir: folder.path().to_string_lossy().into_owned(),
        project_label: "vega".into(),
        task_code: Some("VG-1".into()),
        task_title: Some("A task".into()),
        connections: Vec::new(),
    };
    let events = EventBus::new();
    let frames = events.subscribe();
    let session = ChatSession::new(Id::random(), launch, TerminalMode::Work, SessionOptions::chosen(true, None, None), process, 1 << 20, events);
    Watched { session, frames, _folder: folder }
}

fn drain(frames: &mut Receiver<rekall_core::PublishedEvent>) -> Vec<ChatSessionStreamEvent> {
    let mut seen = Vec::new();
    while let Ok(event) = frames.try_recv() {
        seen.push(event.downcast::<ChatSessionStreamEvent>().expect("only chat-session frames are published").clone());
    }
    seen
}

fn states(frames: &[ChatSessionStreamEvent]) -> Vec<ChatSessionState> {
    frames.iter().map(|frame| frame.state).collect()
}

fn text(chunk: &str) -> ChatBody {
    ChatBody::AssistantText { message_id: "m1".into(), text: chunk.into(), complete: false, parent_tool_use_id: None }
}

fn permission_requested(request_id: &str) -> ChatBody {
    ChatBody::PermissionRequested {
        request_id: request_id.into(),
        tool_use_id: "t1".into(),
        name: "Bash".into(),
        input: ToolInput::Bash { command: "ls".into(), description: None },
    }
}

fn permission_resolved(request_id: &str) -> ChatBody {
    ChatBody::PermissionResolved { request_id: request_id.into(), allowed: true }
}

fn turn_finished() -> ChatBody {
    ChatBody::TurnFinished { usage: TurnUsage::default(), duration_ms: 1, outcome: TurnOutcome::Completed, cost_usd: None, context: None }
}

#[tokio::test]
async fn a_chat_starts_idle_and_announces_nothing_until_it_changes() {
    let mut watched = watched_session();

    assert_eq!(watched.session.view().chat_state, Some(ChatSessionState::Idle));
    assert!(drain(&mut watched.frames).is_empty());
}

#[tokio::test]
async fn streamed_text_announces_working_once() {
    let mut watched = watched_session();

    watched.session.publish(ChatBody::UserMessage { text: "go".into() });
    watched.session.publish(text("a"));
    watched.session.publish(text("b"));

    assert_eq!(states(&drain(&mut watched.frames)), vec![ChatSessionState::Working]);
}

#[tokio::test]
async fn a_prompt_waits_until_the_last_pending_one_is_answered() {
    let mut watched = watched_session();
    watched.session.publish(text("a"));
    drain(&mut watched.frames);

    watched.session.publish(permission_requested("r1"));
    watched.session.publish(permission_requested("r2"));
    watched.session.publish(permission_resolved("r1"));
    watched.session.publish(permission_resolved("r2"));

    let frames = drain(&mut watched.frames);
    assert_eq!(states(&frames), vec![ChatSessionState::Waiting, ChatSessionState::Working]);
    assert_eq!(frames.iter().map(|frame| frame.awaiting_permission).collect::<Vec<_>>(), vec![true, false]);
}

#[tokio::test]
async fn a_finished_turn_goes_idle_even_with_a_prompt_unanswered() {
    let mut watched = watched_session();
    watched.session.publish(permission_requested("r1"));
    drain(&mut watched.frames);

    watched.session.publish(turn_finished());

    let frames = drain(&mut watched.frames);
    assert_eq!(states(&frames), vec![ChatSessionState::Idle]);
    assert!(!frames[0].awaiting_permission);
}

#[tokio::test]
async fn ending_announces_ended_once_and_nothing_leaves_it() {
    let mut watched = watched_session();
    watched.session.publish(text("a"));
    drain(&mut watched.frames);

    watched.session.end(0, "The chat session ended.");
    watched.session.publish(text("late"));

    assert_eq!(states(&drain(&mut watched.frames)), vec![ChatSessionState::Ended]);
    assert_eq!(watched.session.view().chat_state, Some(ChatSessionState::Ended));
}

#[tokio::test]
async fn a_frame_names_the_session_its_task_and_its_project() {
    let mut watched = watched_session();

    watched.session.publish(text("a"));

    let frame = drain(&mut watched.frames).remove(0);
    assert_eq!(frame.terminal_id, watched.session.id);
    assert_eq!(frame.task_id, watched.session.launch.task_id);
    assert_eq!(frame.project_id, watched.session.launch.project_id);
}
