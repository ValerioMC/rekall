//! A chat session end to end against a stand-in headless `claude` that replays a recorded
//! conversation: opened through the terminal route with `kind: CHAT`, followed over Server-Sent
//! Events, written to, resumed from the last event seen, and refused what is not its to take.

mod support;

use std::os::unix::fs::PermissionsExt;
use std::time::Duration;

use rekall_app::StartOptions;
use serde_json::{json, Value};
use support::{app_with, App};

const FAKE_CLAUDE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../rekall-infra/tests/fixtures/fake_claude.sh");
const FAKE_CODEX: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../rekall-infra/tests/fixtures/fake_codex_chat.sh");
const PLAIN_REPLY: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../rekall-infra/tests/fixtures/chat/plain_reply.jsonl");

struct Frame {
    id: u64,
    event: Value,
}

/// An open `GET /api/chat/{id}/events`, read one event at a time.
struct EventStream {
    response: reqwest::Response,
    buffer: String,
}

impl EventStream {
    async fn open(app: &App, id: &str, last_event_id: Option<u64>) -> Self {
        let mut request = app.client.get(app.url(&format!("/api/chat/{id}/events")));
        if let Some(last) = last_event_id {
            request = request.header("Last-Event-ID", last.to_string());
        }
        let response = request.send().await.expect("the server answers");
        assert_eq!(response.status(), 200);
        assert_eq!(response.headers()["content-type"], "text/event-stream");
        Self { response, buffer: String::new() }
    }

    async fn next_block(&mut self) -> Option<String> {
        loop {
            if let Some(end) = self.buffer.find("\n\n") {
                return Some(self.buffer.drain(..end + 2).collect());
            }
            let chunk = tokio::time::timeout(Duration::from_secs(10), self.response.chunk()).await.expect("an event within 10 s").expect("the stream is readable")?;
            self.buffer.push_str(&String::from_utf8_lossy(&chunk));
        }
    }

    async fn next(&mut self) -> Option<Frame> {
        loop {
            if let Some(frame) = frame_of(&self.next_block().await?) {
                return Some(frame);
            }
        }
    }

    async fn backlog(&mut self) -> Vec<Frame> {
        let mut seen = Vec::new();
        while let Some(block) = self.next_block().await {
            if block.contains("event: replayed") {
                return seen;
            }
            seen.extend(frame_of(&block));
        }
        panic!("the stream ended before its backlog did");
    }

    async fn until(&mut self, mut found: impl FnMut(&Value) -> bool) -> Vec<Frame> {
        let mut seen = Vec::new();
        while let Some(frame) = self.next().await {
            let done = found(&frame.event);
            seen.push(frame);
            if done {
                return seen;
            }
        }
        panic!("the stream ended before the event was seen: {:?}", seen.iter().map(|frame| &frame.event["type"]).collect::<Vec<_>>());
    }
}

fn frame_of(block: &str) -> Option<Frame> {
    let mut id = None;
    let mut data = String::new();
    for line in block.lines() {
        if let Some(value) = line.strip_prefix("id:") {
            id = value.trim().parse().ok();
        } else if let Some(value) = line.strip_prefix("data:") {
            data.push_str(value.trim_start());
        }
    }
    Some(Frame { id: id?, event: serde_json::from_str(&data).ok()? })
}

fn is_turn_finished(event: &Value) -> bool {
    event["type"] == "turnFinished"
}

fn types(frames: &[Frame]) -> Vec<String> {
    frames.iter().map(|frame| frame.event["type"].as_str().unwrap_or_default().to_string()).collect()
}

async fn chat_app(stubs: &tempfile::TempDir) -> App {
    let received = stubs.path().join("received.txt");
    let stub = stubs.path().join("stub-claude");
    std::fs::write(
        &stub,
        format!("#!/bin/sh\nexport FAKE_CLAUDE_FIXTURE='{PLAIN_REPLY}' FAKE_CLAUDE_RECEIVED='{}'\nexec '{FAKE_CLAUDE}' \"$@\"\n", received.display()),
    )
    .unwrap();
    std::fs::set_permissions(&stub, std::fs::Permissions::from_mode(0o755)).unwrap();
    app_with(
        &[("rekall.claude.cli-path", stub.to_str().unwrap()), ("rekall.terminal.sweep-minutes", "60")],
        StartOptions { no_restart: true, ..StartOptions::default() },
    )
    .await
}

async fn open_chat(app: &App, folder: &std::path::Path) -> String {
    let company = app.a_company("Acme").await;
    let project = app.a_project_in(&company, "alpha", folder).await;
    let task = app.a_task(&project, "one").await;
    let opened = app.post(&format!("/api/tasks/{task}/terminals"), json!({ "kind": "CHAT", "skipPermissions": true })).await;
    assert_eq!(opened.status, 201);
    assert_eq!(opened.str("kind"), "CHAT");
    opened.str("id")
}

#[tokio::test]
async fn a_chat_session_streams_its_turns_takes_a_message_and_resumes_from_the_last_event_seen() {
    let stubs = tempfile::tempdir().unwrap();
    let app = chat_app(&stubs).await;
    let folder = tempfile::tempdir().unwrap();
    let id = open_chat(&app, folder.path()).await;
    assert_eq!(app.get("/api/terminals").await.list().len(), 1);

    let mut events = EventStream::open(&app, &id, None).await;
    let first_turn = events.until(is_turn_finished).await;
    assert_eq!(first_turn[0].event["type"], "userMessage");
    assert_eq!(first_turn[0].event["text"], "/rk task:AL-1");
    assert!(first_turn.iter().any(|frame| frame.event["type"] == "assistantText" && frame.event["text"] == "pong"));
    assert_eq!(first_turn.iter().map(|frame| frame.id).collect::<Vec<_>>(), (1..=first_turn.len() as u64).collect::<Vec<_>>());

    let sent = app.post(&format!("/api/chat/{id}/messages"), json!({ "text": "  hello  " })).await;
    assert_eq!(sent.status, 204);
    let second_turn = events.until(is_turn_finished).await;
    assert_eq!(second_turn[0].event["type"], "userMessage");
    assert_eq!(second_turn[0].event["text"], "hello");
    assert!(second_turn.iter().any(|frame| frame.event["type"] == "assistantText" && frame.event["text"] == "ping"));

    let last_seen = first_turn.last().unwrap().id;
    let mut resumed = EventStream::open(&app, &id, Some(last_seen)).await;
    let newer = resumed.until(is_turn_finished).await;
    assert_eq!(newer.first().unwrap().id, last_seen + 1);
    assert_eq!(types(&newer), types(&second_turn));

    assert_eq!(app.delete(&format!("/api/terminals/{id}")).await.status, 204);
    app.stop().await;
}

#[tokio::test]
async fn a_reader_is_told_where_the_events_from_before_it_end() {
    let stubs = tempfile::tempdir().unwrap();
    let app = chat_app(&stubs).await;
    let folder = tempfile::tempdir().unwrap();
    let id = open_chat(&app, folder.path()).await;
    let first_turn = EventStream::open(&app, &id, None).await.until(is_turn_finished).await;

    let mut late = EventStream::open(&app, &id, None).await;
    assert_eq!(types(&late.backlog().await), types(&first_turn));
    assert_eq!(app.post(&format!("/api/chat/{id}/messages"), json!({ "text": "hello" })).await.status, 204);
    let second_turn = late.until(is_turn_finished).await;
    assert_eq!(second_turn[0].event["text"], "hello");

    let mut up_to_date = EventStream::open(&app, &id, Some(second_turn.last().unwrap().id)).await;
    assert!(up_to_date.backlog().await.is_empty());
    assert_eq!(app.delete(&format!("/api/terminals/{id}")).await.status, 204);
    app.stop().await;
}

#[tokio::test]
async fn refinement_reuses_a_matching_chat_and_keeps_a_conflicting_prompt_out() {
    let stubs = tempfile::tempdir().unwrap();
    let app = chat_app(&stubs).await;
    let folder = tempfile::tempdir().unwrap();
    let id = open_chat(&app, folder.path()).await;
    let task = app.get(&format!("/api/terminals/{id}")).await.str("taskId");
    let path = format!("/api/tasks/{task}/terminals");
    let mut events = EventStream::open(&app, &id, None).await;
    events.until(is_turn_finished).await;

    let refused = app.post(&path, json!({ "provider": "CODEX", "kind": "TERMINAL", "mode": "REFINE" })).await;
    assert_eq!(refused.status, 409);
    assert!(refused.str("detail").contains("Claude Code Chat"));

    let reused = app.post(&path, json!({ "provider": "CLAUDE", "kind": "TERMINAL", "mode": "REFINE" })).await;
    assert_eq!(reused.status, 201);
    assert_eq!(reused.str("id"), id);
    assert_eq!(reused.str("kind"), "CHAT");

    let turn = events.until(is_turn_finished).await;
    assert_eq!(turn[0].event["text"], "/rk task:AL-1 refine");
    let received = std::fs::read_to_string(stubs.path().join("received.txt")).unwrap();
    assert_eq!(received.matches("refine").count(), 1);
    assert_refinement_answer_in_the_ledger(&app, &task).await;
    assert_eq!(app.get("/api/terminals").await.list().len(), 1);
    assert_eq!(app.delete(&format!("/api/terminals/{id}")).await.status, 204);
    app.stop().await;
}

async fn assert_refinement_answer_in_the_ledger(app: &App, task: &str) {
    app.call_tool("rekall_decision", json!({
        "anchors": "task:AL-1",
        "action": "ask",
        "key": "region",
        "question": "Which region should host the service?",
        "source": "chat"
    })).await;
    app.call_tool("rekall_decision", json!({
        "anchors": "task:AL-1",
        "action": "answer",
        "key": "region",
        "answer": "eu-west-1"
    })).await;

    let decisions = app.get(&format!("/api/tasks/{task}/decisions")).await;
    assert_eq!(decisions.status, 200);
    assert_eq!(decisions.body["decisions"][0]["answer"], "eu-west-1");
    assert_eq!(decisions.body["decisions"][0]["source"], "CHAT");
}

#[tokio::test]
async fn codex_chat_refinement_uses_the_existing_task_decisions_ledger() {
    let home = tempfile::tempdir().unwrap();
    let bin = home.path().join(".local/bin");
    std::fs::create_dir_all(&bin).unwrap();
    std::fs::copy(FAKE_CODEX, bin.join("codex")).unwrap();
    let app = app_with(&[("user.home", home.path().to_str().unwrap())], StartOptions { no_restart: true, ..StartOptions::default() }).await;
    let company = app.a_company("Acme").await;
    let folder = tempfile::tempdir().unwrap();
    let project = app.a_project_in(&company, "alpha", folder.path()).await;
    let task = app.a_task(&project, "Deploy the service").await;
    app.a_step(&task, "Deploy", None).await;
    let steps_url = format!("/api/tasks/{task}/steps");
    let before = app.get(&steps_url).await.list();

    let opened = app.post(&format!("/api/tasks/{task}/terminals"), json!({ "provider": "CODEX", "kind": "CHAT", "mode": "REFINE" })).await;
    assert_eq!(opened.status, 201, "{:?}", opened.body);
    assert_eq!(opened.str("provider"), "CODEX");
    assert_eq!(opened.str("kind"), "CHAT");
    let id = opened.str("id");
    let mut events = EventStream::open(&app, &id, None).await;
    let question = events.until(is_turn_finished).await;
    assert!(question.iter().any(|frame| frame.event["text"] == "Which region should host the service?"));

    assert_eq!(app.post(&format!("/api/chat/{id}/messages"), json!({ "text": "eu-west-1" })).await.status, 204);
    let answer = events.until(is_turn_finished).await;
    assert!(answer.iter().any(|frame| frame.event["text"] == "I will use eu-west-1."));
    assert_refinement_answer_in_the_ledger(&app, &task).await;
    assert_eq!(app.get(&steps_url).await.list(), before);

    app.stop().await;
}

#[tokio::test]
async fn closing_a_chat_session_ends_its_stream_with_the_end_event() {
    let stubs = tempfile::tempdir().unwrap();
    let app = chat_app(&stubs).await;
    let folder = tempfile::tempdir().unwrap();
    let id = open_chat(&app, folder.path()).await;
    let mut events = EventStream::open(&app, &id, None).await;
    events.until(is_turn_finished).await;

    app.delete(&format!("/api/terminals/{id}")).await;

    let ending = events.until(|event| event["type"] == "ended").await;
    assert_eq!(ending.last().unwrap().event["detail"], "Closed from the console.");
    assert!(events.next().await.is_none());
    assert_eq!(app.get(&format!("/api/chat/{id}/events")).await.status, 404);
    app.stop().await;
}

#[tokio::test]
async fn what_is_not_a_live_chat_session_or_a_valid_request_is_refused() {
    let stubs = tempfile::tempdir().unwrap();
    let app = chat_app(&stubs).await;
    let folder = tempfile::tempdir().unwrap();
    let id = open_chat(&app, folder.path()).await;
    let unknown = rekall_kernel::Id::random();

    assert_eq!(app.post(&format!("/api/chat/{id}/messages"), json!({ "text": "   " })).await.status, 400);
    assert_eq!(app.post(&format!("/api/chat/{id}/messages"), json!({ "text": "a".repeat(20_001) })).await.status, 400);
    assert_eq!(app.post(&format!("/api/chat/{unknown}/messages"), json!({ "text": "hi" })).await.status, 404);
    assert_eq!(app.post_empty(&format!("/api/chat/{unknown}/interrupt")).await.status, 404);
    assert_eq!(app.post(&format!("/api/chat/{id}/permissions/not-a-uuid"), json!({})).await.status, 400);
    assert_eq!(app.post(&format!("/api/chat/{id}/permissions/not-a-uuid"), json!({ "allow": true })).await.status, 404);
    assert_eq!(app.post("/api/chat/not-a-uuid/messages", json!({ "text": "hi" })).await.status, 400);

    let foreign = app.client.get(app.url(&format!("/api/chat/{id}/events"))).header("Origin", "https://evil.example").send().await.unwrap();
    assert_eq!(foreign.status(), 403);

    assert_eq!(app.delete(&format!("/api/terminals/{id}")).await.status, 204);
    assert_eq!(app.post(&format!("/api/chat/{id}/messages"), json!({ "text": "hi" })).await.status, 404);
    app.stop().await;
}
