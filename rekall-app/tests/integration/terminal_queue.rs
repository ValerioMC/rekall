//! `TerminalApiTest` and `RunQueueApiTest`: the in-app terminal and the run queue end to end,
//! against a stub that stands in for the interactive `claude` TUI, with the usage reading set by
//! the test as its `@MockitoBean` did.

mod support;

use std::os::unix::fs::PermissionsExt;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures::{SinkExt, StreamExt};
use rekall_app::StartOptions;
use rekall_core::claude::{ClaudeUsageView, Limit, Severity, UsageReader};
use rekall_kernel::Instant;
use serde_json::{json, Value};
use support::{app_with, await_until, id, App};
use tokio_tungstenite::tungstenite::Message;

fn write_stub(folder: &std::path::Path, banner: &str) -> std::path::PathBuf {
    let stub = folder.join(format!("fake-claude-{}.sh", rekall_kernel::Id::random()));
    std::fs::write(&stub, format!("#!/bin/sh\necho \"{banner}\"\nwhile IFS= read -r line; do\n  echo \"got:$line\"\ndone\n")).unwrap();
    std::fs::set_permissions(&stub, std::fs::Permissions::from_mode(0o755)).unwrap();
    stub
}

async fn close_live_terminals(app: &App) {
    for row in app.get("/api/terminals").await.list() {
        app.delete(&format!("/api/terminals/{}", row["id"].as_str().unwrap())).await;
    }
}

// ---------------------------------------------------------------- TerminalApiTest

const BANNER: &str = "rekall-terminal-stub-ready";

async fn terminal_app(stubs: &tempfile::TempDir) -> App {
    let stub = write_stub(stubs.path(), BANNER);
    app_with(
        &[("rekall.claude.cli-path", stub.to_str().unwrap()), ("rekall.terminal.sweep-minutes", "60")],
        StartOptions { no_restart: true, ..StartOptions::default() },
    )
    .await
}

async fn a_task_with_folder(app: &App, folder: &std::path::Path) -> String {
    let company = app.a_company("Acme").await;
    let project = app.a_project_in(&company, "vega", folder).await;
    id(&app
        .post("/api/tasks", json!({ "label": "report-builder", "title": "Report builder", "status": "IN_PROGRESS", "projectId": project }))
        .await)
}

#[tokio::test]
async fn open_connect_the_pipe_see_the_banner_and_an_echoed_line_close() {
    let stubs = tempfile::tempdir().unwrap();
    let app = terminal_app(&stubs).await;
    let folder = tempfile::tempdir().unwrap();
    let task_id = a_task_with_folder(&app, folder.path()).await;

    let opened = app.post(&format!("/api/tasks/{task_id}/terminals"), json!({ "skipPermissions": true })).await;
    assert_eq!(opened.status, 201);
    let id = opened.str("id");
    assert_eq!(opened.get("live"), &json!(true));
    assert_contains!(opened.str("anchors"), "task:");
    assert_eq!(app.get("/api/terminals").await.list().len(), 1);
    assert_eq!(app.get(&format!("/api/terminals/{id}")).await.str("id"), id);

    let url = format!("ws://localhost:{}/api/terminal/{id}/io", app.running.as_ref().unwrap().port);
    let (mut socket, _) = tokio_tungstenite::connect_async(url).await.unwrap();
    let mut seen = String::new();
    let mut read_until = async |socket: &mut tokio_tungstenite::WebSocketStream<_>, wanted: &str| {
        while !seen.contains(wanted) {
            match tokio::time::timeout(Duration::from_secs(10), socket.next()).await.unwrap().unwrap().unwrap() {
                Message::Binary(bytes) => seen.push_str(&String::from_utf8_lossy(&bytes)),
                Message::Text(_) => {}
                other => panic!("unexpected frame {other:?}"),
            }
        }
    };
    read_until(&mut socket, BANNER).await;
    socket.send(Message::Binary(b"ping\n".to_vec().into())).await.unwrap();
    read_until(&mut socket, "got:ping").await;
    socket.close(None).await.unwrap();

    assert_eq!(app.delete(&format!("/api/terminals/{id}")).await.status, 204);
    assert!(app.get("/api/terminals").await.list().is_empty());
    app.stop().await;
}

#[tokio::test]
async fn a_task_whose_project_has_no_folder_is_refused() {
    let stubs = tempfile::tempdir().unwrap();
    let app = terminal_app(&stubs).await;
    let company = app.a_company("Acme").await;
    let project = app.a_project(&company, "vega", "ACTIVE").await;
    let task = id(&app
        .post("/api/tasks", json!({ "label": "no-folder", "title": "No folder", "status": "TODO", "projectId": project }))
        .await);

    let response = app.post(&format!("/api/tasks/{task}/terminals"), json!({ "skipPermissions": true })).await;

    assert_eq!(response.status, 400);
    assert!(app.get("/api/terminals").await.list().is_empty());
    app.stop().await;
}

#[tokio::test]
async fn connecting_to_an_unknown_terminal_id_closes_the_socket_instead_of_hanging() {
    let stubs = tempfile::tempdir().unwrap();
    let app = terminal_app(&stubs).await;
    let url = format!("ws://localhost:{}/api/terminal/{}/io", app.running.as_ref().unwrap().port, rekall_kernel::Id::random());
    let (mut socket, _) = tokio_tungstenite::connect_async(url).await.unwrap();

    let closed = tokio::time::timeout(Duration::from_secs(10), async {
        loop {
            match socket.next().await {
                None | Some(Err(_)) | Some(Ok(Message::Close(_))) => return,
                Some(Ok(_)) => continue,
            }
        }
    })
    .await;
    assert!(closed.is_ok(), "the socket was closed");
    app.stop().await;
}

#[tokio::test]
async fn a_terminal_opened_after_saving_the_tracing_settings_starts_claude_with_the_trace_variables() {
    let stubs = tempfile::tempdir().unwrap();
    let stub = stubs.path().join("fake-claude-tracing.sh");
    std::fs::write(&stub, "#!/bin/sh\necho \"$OTEL_EXPORTER_OTLP_ENDPOINT $OTEL_RESOURCE_ATTRIBUTES\" > traces.txt\nwhile IFS= read -r line; do :; done\n").unwrap();
    std::fs::set_permissions(&stub, std::fs::Permissions::from_mode(0o755)).unwrap();
    let app = app_with(&[("rekall.claude.cli-path", stub.to_str().unwrap())], StartOptions { no_restart: true, ..StartOptions::default() }).await;
    let folder = tempfile::tempdir().unwrap();
    let task_id = a_task_with_folder(&app, folder.path()).await;

    let saved = app
        .put("/api/telemetry/settings", json!({ "enabled": true, "host": "http://localhost:3000", "publicKey": "pk-lf-one", "secretKey": "sk-lf-two" }))
        .await;
    assert_eq!(saved.status, 200);
    assert_eq!(saved.get("secretSaved"), &json!(true));
    let read = app.get("/api/telemetry/settings").await;
    assert_eq!(read.get("publicKey"), &json!("pk-lf-one"));
    assert!(!read.text.contains("sk-lf-two"), "the secret key is never handed back");

    assert_eq!(app.post(&format!("/api/tasks/{task_id}/terminals"), json!({})).await.status, 201);

    let traces = folder.path().join("traces.txt");
    await_until(10, || async { traces.exists() && std::fs::read_to_string(&traces).is_ok_and(|text| text.ends_with('\n')) }).await;
    assert_eq!(
        std::fs::read_to_string(&traces).unwrap().trim(),
        "http://localhost:3000/api/public/otel rekall.project=vega,rekall.task=VE-1"
    );
    close_live_terminals(&app).await;
    app.stop().await;
}

// ---------------------------------------------------------------- RunQueueApiTest

struct SetUsage(Mutex<ClaudeUsageView>);

#[async_trait::async_trait]
impl UsageReader for SetUsage {
    async fn current(&self) -> ClaudeUsageView {
        self.0.lock().unwrap().clone()
    }

    async fn refresh(&self) -> ClaudeUsageView {
        self.current().await
    }
}

struct Queue {
    app: App,
    usage: Arc<SetUsage>,
    project_id: String,
    session_reset: Instant,
    _stubs: tempfile::TempDir,
    _folder: tempfile::TempDir,
}

fn reading(session_percent: f64, session_reset: Instant) -> ClaudeUsageView {
    ClaudeUsageView::ok(
        vec![
            Limit { key: "session".into(), label: "Session".into(), percent: session_percent, severity: Severity::Normal, resets_at: Some(session_reset) },
            Limit {
                key: "weekly_all".into(),
                label: "Weekly · all models".into(),
                percent: 5.0,
                severity: Severity::Normal,
                resets_at: Some(session_reset.plus(chrono::TimeDelta::days(3))),
            },
        ],
        Instant::now(),
    )
}

async fn queue_app() -> Queue {
    let stubs = tempfile::tempdir().unwrap();
    let stub = write_stub(stubs.path(), "rekall-queue-stub-ready");
    let session_reset = Instant::now().plus(chrono::TimeDelta::hours(2));
    let usage = Arc::new(SetUsage(Mutex::new(reading(10.0, session_reset))));
    let app = app_with(
        &[
            ("rekall.claude.cli-path", stub.to_str().unwrap()),
            ("rekall.terminal.sweep-minutes", "60"),
            ("rekall.run-queue.tick-seconds", "1"),
            ("rekall.run-queue.settle-grace-seconds", "0"),
        ],
        StartOptions { no_restart: true, usage: Some(usage.clone()), ..StartOptions::default() },
    )
    .await;
    let folder = tempfile::tempdir().unwrap();
    let company = app.a_company("Acme").await;
    let project_id = app.a_project_in(&company, "vega", folder.path()).await;
    Queue { app, usage, project_id, session_reset, _stubs: stubs, _folder: folder }
}

impl Queue {
    fn usage_at(&self, session_percent: f64) {
        *self.usage.0.lock().unwrap() = reading(session_percent, self.session_reset);
    }

    async fn task(&self, label: &str, title: &str) -> String {
        id(&self
            .app
            .post("/api/tasks", json!({ "label": label, "title": title, "status": "IN_PROGRESS", "projectId": self.project_id }))
            .await)
    }

    /// A step as the console leaves it once promoted: open, on the checklist a session reads.
    async fn open_step(&self, task_id: &str, title: &str) {
        self.app.a_step(task_id, title, None).await;
    }

    async fn enqueue(&self, task_id: &str) {
        self.app.post("/api/run-queue/items", json!({ "taskId": task_id })).await;
    }

    async fn queue(&self) -> Value {
        self.app.get("/api/run-queue").await.body
    }

    async fn item(&self, index: usize) -> Value {
        self.queue().await["items"][index].clone()
    }

    async fn item_state(&self, index: usize) -> String {
        self.item(index).await["state"].as_str().unwrap_or("none").to_string()
    }

    async fn queue_state(&self) -> String {
        self.queue().await["state"].as_str().unwrap().to_string()
    }

    async fn terminal_on(&self, task_id: &str) -> Option<String> {
        self.app
            .get("/api/terminals")
            .await
            .list()
            .iter()
            .find(|row| row["taskId"] == task_id)
            .map(|row| row["id"].as_str().unwrap().to_string())
    }

    async fn claim(&self, task_label: &str, step: &str) {
        self.app
            .call_tool("rekall_step", json!({ "anchors": format!("project:vega task:{task_label}"), "step": step, "state": "claimed" }))
            .await;
    }

    async fn tear_down(self) {
        self.app.post("/api/run-queue/stop", json!({})).await;
        close_live_terminals(&self.app).await;
        self.app.stop().await;
    }
}

#[tokio::test]
async fn runs_each_task_in_its_own_terminal_one_after_the_other_and_goes_idle_at_the_end() {
    let q = queue_app().await;
    let checklist = q.task("report-builder", "Report builder").await;
    q.open_step(&checklist, "Build the export").await;
    q.open_step(&checklist, "Expose the download").await;
    let stepless = q.task("fix-readme", "Fix readme").await;
    q.enqueue(&checklist).await;
    q.enqueue(&stepless).await;

    let started = q.app.post("/api/run-queue/start", json!({})).await;
    assert_eq!(started.str("state"), "RUNNING");

    await_until(15, || async { q.item_state(0).await == "RUNNING" && q.terminal_on(&checklist).await.is_some() }).await;
    q.claim("report-builder", "1").await;
    await_until(15, || async { q.item_state(0).await == "RUNNING" }).await;
    assert!(q.terminal_on(&checklist).await.is_some(), "one claim of two leaves the session working");

    q.claim("report-builder", "2").await;
    await_until(15, || async { q.item_state(0).await == "FINISHED" && q.item_state(1).await == "RUNNING" }).await;
    assert!(q.terminal_on(&checklist).await.is_none());
    assert!(q.terminal_on(&stepless).await.is_some());

    // `claimedByWrapup`: what a Claude-written wrapup does to a stepless task.
    q.app.call_tool("rekall_wrapup", json!({ "anchors": "project:vega task:fix-readme", "body": "Done." })).await;
    await_until(15, || async { q.item_state(1).await == "FINISHED" && q.queue_state().await == "IDLE" }).await;
    assert!(q.terminal_on(&stepless).await.is_none());
    q.tear_down().await;
}

/// A step as the console leaves it once promoted, set to open a session of its own.
async fn open_step_in_new_session(app: &App, task_id: &str, title: &str) {
    let step_id = app.a_step(task_id, title, None).await;
    let opened = app.patch(&format!("/api/steps/{step_id}/session"), json!({ "startsSession": true })).await;
    assert_eq!(opened.status, 200);
}

#[tokio::test]
async fn a_queued_task_goes_on_in_a_fresh_terminal_when_the_next_step_opens_a_session() {
    let q = queue_app().await;
    let checklist = q.task("report-builder", "Report builder").await;
    q.open_step(&checklist, "Build the export").await;
    q.open_step(&checklist, "Expose the download").await;
    open_step_in_new_session(&q.app, &checklist, "Document it").await;
    q.enqueue(&checklist).await;
    q.app.post("/api/run-queue/start", json!({})).await;
    await_until(15, || async { q.item_state(0).await == "RUNNING" && q.terminal_on(&checklist).await.is_some() }).await;
    let first = q.terminal_on(&checklist).await.unwrap();

    q.claim("report-builder", "1").await;
    q.claim("report-builder", "2").await;

    await_until(15, || async { q.terminal_on(&checklist).await.is_some_and(|now| now != first) }).await;
    assert_eq!(q.item_state(0).await, "RUNNING", "the item goes on in the new session");
    let second = q.terminal_on(&checklist).await.unwrap();
    assert_eq!(q.app.get("/api/terminals").await.list().len(), 1, "the first session is closed");

    q.claim("report-builder", "3").await;
    await_until(15, || async { q.item_state(0).await == "FINISHED" && q.queue_state().await == "IDLE" }).await;
    assert_eq!(q.terminal_on(&checklist).await, None);
    assert_ne!(first, second);
    q.tear_down().await;
}

#[tokio::test]
async fn a_task_run_by_hand_goes_on_in_a_fresh_terminal_when_the_next_step_opens_a_session() {
    let stubs = tempfile::tempdir().unwrap();
    let stub = write_stub(stubs.path(), BANNER);
    let app = app_with(
        &[
            ("rekall.claude.cli-path", stub.to_str().unwrap()),
            ("rekall.terminal.sweep-minutes", "60"),
            ("rekall.run-queue.settle-grace-seconds", "0"),
        ],
        StartOptions { no_restart: true, ..StartOptions::default() },
    )
    .await;
    let folder = tempfile::tempdir().unwrap();
    let task_id = a_task_with_folder(&app, folder.path()).await;
    app.a_step(&task_id, "Build the export", None).await;
    open_step_in_new_session(&app, &task_id, "Document it").await;
    let first = app.post(&format!("/api/tasks/{task_id}/terminals"), json!({ "skipPermissions": true })).await.str("id");

    app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "claimed" })).await;

    await_until(15, || async {
        let live = app.get("/api/terminals").await.list();
        live.len() == 1 && live[0]["id"].as_str() != Some(first.as_str())
    })
    .await;
    close_live_terminals(&app).await;
    app.stop().await;
}

#[tokio::test]
async fn a_task_with_nothing_open_is_skipped_and_a_session_that_ends_early_fails_its_item() {
    let q = queue_app().await;
    let claimed = q.task("done-already", "Done already").await;
    q.open_step(&claimed, "Only step").await;
    q.claim("done-already", "1").await;
    let quitter = q.task("quitter", "Quitter").await;
    q.open_step(&quitter, "Never claimed").await;
    q.enqueue(&claimed).await;
    q.enqueue(&quitter).await;

    q.app.post("/api/run-queue/start", json!({})).await;

    await_until(15, || async { q.item_state(0).await == "SKIPPED" && q.item_state(1).await == "RUNNING" }).await;
    let terminal = q.terminal_on(&quitter).await.expect("a terminal on the quitter");
    q.app.delete(&format!("/api/terminals/{terminal}")).await;

    await_until(15, || async { q.item_state(1).await == "FAILED" && q.queue_state().await == "IDLE" }).await;
    let detail = q.item(1).await["detail"].clone();
    assert_contains!(detail.as_str().unwrap(), "ended before");
    q.tear_down().await;
}

#[tokio::test]
async fn over_the_ceiling_at_the_start_the_queue_holds_until_the_session_window_resets() {
    let q = queue_app().await;
    let task = q.task("report-builder", "Report builder").await;
    q.enqueue(&task).await;
    q.app.put("/api/run-queue/settings", json!({ "ceilingPercent": 80, "skipPermissions": true })).await;
    q.usage_at(85.0);

    q.app.post("/api/run-queue/start", json!({})).await;

    await_until(15, || async { q.queue_state().await == "HOLDING" }).await;
    assert!(q.terminal_on(&task).await.is_none());
    assert_eq!(q.item_state(0).await, "QUEUED");
    let queue = q.queue().await;
    let hold_until = Instant::parse(queue["holdUntil"].as_str().unwrap()).unwrap();
    assert!(hold_until.is_after(&q.session_reset));
    assert_contains!(queue["holdReason"].as_str().unwrap(), "85%");
    q.tear_down().await;
}

#[tokio::test]
async fn crossing_the_ceiling_at_a_claim_closes_the_session_and_puts_the_task_back_at_the_head() {
    let q = queue_app().await;
    let task = q.task("report-builder", "Report builder").await;
    q.open_step(&task, "Build the export").await;
    q.open_step(&task, "Expose the download").await;
    q.enqueue(&task).await;
    q.app.put("/api/run-queue/settings", json!({ "ceilingPercent": 80 })).await;

    q.app.post("/api/run-queue/start", json!({})).await;
    await_until(15, || async { q.terminal_on(&task).await.is_some() }).await;

    q.usage_at(82.0);
    q.app
        .call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "2", "state": "running" }))
        .await;
    q.claim("report-builder", "1").await;

    await_until(15, || async { q.queue_state().await == "HOLDING" && q.terminal_on(&task).await.is_none() }).await;
    assert_eq!(q.item_state(0).await, "QUEUED");
    let detail = q.item(0).await["detail"].clone();
    assert_contains!(detail.as_str().unwrap(), "ceiling");
    let steps = q.app.get(&format!("/api/tasks/{task}/steps")).await.list();
    assert_eq!(steps[1]["state"], "OPEN", "a step the session had started is left open for the next one");
    q.tear_down().await;
}

#[tokio::test]
async fn a_start_time_in_the_future_schedules_the_queue_stop_disarms_it() {
    let q = queue_app().await;
    let task = q.task("report-builder", "Report builder").await;
    q.enqueue(&task).await;

    let at = Instant::now().plus(chrono::TimeDelta::hours(3));
    let scheduled = q.app.post("/api/run-queue/start", json!({ "startAt": at.to_string() })).await;

    assert_eq!(scheduled.str("state"), "SCHEDULED");
    assert_eq!(Instant::parse(&scheduled.str("startAt")).unwrap(), at);

    let stopped = q.app.post("/api/run-queue/stop", json!({})).await;
    assert_eq!(stopped.str("state"), "IDLE");
    assert!(stopped.get("startAt").is_null());
    q.tear_down().await;
}

#[tokio::test]
async fn running_in_the_queue_starts_at_once_when_idle_and_otherwise_waits_its_turn() {
    let q = queue_app().await;
    let first = q.task("report-builder", "Report builder").await;
    q.open_step(&first, "Build the export").await;
    let second = q.task("fix-readme", "Fix readme").await;
    q.open_step(&second, "Reword the intro").await;

    let started = q.app.post("/api/run-queue/runs", json!({ "taskId": first })).await;
    assert_eq!(started.status, 200);
    assert_eq!(started.str("state"), "RUNNING");
    assert_eq!(started.body["items"][0]["provider"], "CLAUDE");
    await_until(15, || async { q.item_state(0).await == "RUNNING" && q.terminal_on(&first).await.is_some() }).await;

    let waiting = q.app.post("/api/run-queue/runs", json!({ "taskId": second })).await;
    assert_eq!(waiting.status, 200);
    assert_eq!(q.item_state(1).await, "QUEUED");
    assert!(q.terminal_on(&second).await.is_none());
    assert_eq!(q.app.post("/api/run-queue/runs", json!({ "taskId": first })).await.status, 409);

    q.claim("report-builder", "1").await;
    await_until(15, || async { q.item_state(0).await == "FINISHED" && q.item_state(1).await == "RUNNING" }).await;
    assert!(q.terminal_on(&second).await.is_some());

    q.claim("fix-readme", "1").await;
    await_until(15, || async { q.item_state(1).await == "FINISHED" && q.queue_state().await == "IDLE" }).await;
    q.tear_down().await;
}

#[tokio::test]
async fn queue_provider_switch_setting_round_trips_through_the_api_and_stream() {
    let folder = tempfile::tempdir().unwrap();
    let url = format!("sqlite:{}", folder.path().join("queue.db").display());
    let properties = [("rekall.database.url", url.as_str())];
    let options = || StartOptions { no_restart: true, ..StartOptions::default() };
    let app = app_with(&properties, options()).await;
    let settings = "/api/run-queue/settings";
    let queue = "/api/run-queue";
    assert_eq!(app.get(queue).await.get("autoSwitchProvider"), &json!(false));
    let mut events = app.open_stream().await;

    for (request, enabled) in [
        (json!({ "autoSwitchProvider": true }), true),
        (json!({ "ceilingPercent": 80 }), true),
        (json!({ "autoSwitchProvider": null }), true),
        (json!({ "autoSwitchProvider": false }), false),
        (json!({ "autoSwitchProvider": true }), true),
    ] {
        let saved = app.put(settings, request).await;
        assert_eq!(saved.status, 200);
        assert_eq!(saved.get("autoSwitchProvider"), &json!(enabled));
        assert_eq!(app.get(queue).await.body, saved.body);
        events.await_line("event:run-queue", 5).await;
        let frame = events.await_line("data:", 5).await;
        assert_eq!(serde_json::from_str::<Value>(frame.strip_prefix("data:").unwrap()).unwrap(), saved.body);
    }

    assert_eq!(app.put(settings, json!({ "autoSwitchProvider": "false" })).await.status, 400);
    drop(events);
    app.stop().await;

    let reopened = app_with(&properties, options()).await;
    assert_eq!(reopened.get(queue).await.get("autoSwitchProvider"), &json!(true));
    reopened.stop().await;
}

#[tokio::test]
async fn add_and_run_store_each_provider_through_restart_recovery() {
    let folder = tempfile::tempdir().unwrap();
    let url = format!("sqlite:{}", folder.path().join("queue.db").display());
    let properties = [("rekall.database.url", url.as_str())];
    let app = app_with(&properties, StartOptions { no_restart: true, ..StartOptions::default() }).await;
    let claude = a_task_with_folder(&app, folder.path()).await;
    let project = app.get(&format!("/api/tasks/{claude}")).await.str("projectId");
    let codex = id(&app.post("/api/tasks", json!({
        "label": "second", "title": "Second", "status": "IN_PROGRESS", "projectId": project
    })).await);
    let account_default = id(&app.post("/api/tasks", json!({
        "label": "third", "title": "Third", "status": "IN_PROGRESS", "projectId": project
    })).await);
    let mut events = app.open_stream().await;

    let added = app.post("/api/run-queue/items", json!({
        "taskId": claude, "claudeOptions": { "model": " Sonnet ", "effort": "HIGH" }
    })).await;
    assert_eq!(added.status, 200);
    assert_eq!(added.body["items"][0]["provider"], "CLAUDE");
    assert!(added.body["items"][0]["codexOptions"].is_null());
    assert_eq!(added.body["items"][0]["claudeOptions"], json!({ "model": "sonnet", "effort": "high" }));
    events.await_line("event:run-queue", 5).await;
    let frame = events.await_line("data:", 5).await;
    assert_eq!(serde_json::from_str::<Value>(frame.strip_prefix("data:").unwrap()).unwrap(), added.body);
    drop(events);

    let scheduled = app.post("/api/run-queue/start", json!({ "startAt": Instant::now().plus_minutes(60).to_string() })).await;
    assert_eq!(scheduled.str("state"), "SCHEDULED");

    let options = json!({ "model": "example/codex", "effort": "high", "skipPermissions": true });
    let mixed = app.post("/api/run-queue/runs", json!({ "taskId": codex, "provider": "CODEX", "codexOptions": options })).await;
    assert_eq!(mixed.status, 200);
    assert_eq!(mixed.str("state"), "SCHEDULED");
    assert_eq!(mixed.body["items"][1]["provider"], "CODEX");
    assert_eq!(mixed.body["items"][1]["codexOptions"], options);
    assert!(mixed.body["items"][1]["claudeOptions"].is_null());
    let delegated = app.post("/api/run-queue/runs", json!({
        "taskId": account_default, "claudeOptions": { "model": "default", "effort": null }
    })).await;
    assert_eq!(delegated.status, 200);
    assert_eq!(delegated.body["items"][2]["claudeOptions"], json!({ "model": null, "effort": null }));
    app.execute("UPDATE run_queue_item SET state = 'RUNNING' WHERE task_id = ?", vec![support::uuid_value(&codex)]).await;
    app.stop().await;

    let reopened = app_with(&properties, StartOptions { no_restart: true, ..StartOptions::default() }).await;
    await_until(5, || async { reopened.get("/api/run-queue").await.body["items"][1]["state"] == "QUEUED" }).await;
    let recovered = reopened.get("/api/run-queue").await;
    assert_eq!(recovered.str("state"), "SCHEDULED");
    assert_eq!(recovered.body["items"][0], mixed.body["items"][0]);
    assert_eq!(recovered.body["items"][2], delegated.body["items"][2]);
    let recovered_codex = &recovered.body["items"][1];
    assert_eq!(recovered_codex["state"], "QUEUED");
    assert_eq!(recovered_codex["provider"], "CODEX");
    assert_eq!(recovered_codex["codexOptions"], options);
    reopened.stop().await;
}

#[tokio::test]
async fn a_saved_versioned_choice_reaches_the_claude_code_the_queue_starts() {
    let stubs = tempfile::tempdir().unwrap();
    let stub = stubs.path().join("fake-claude-arguments.sh");
    std::fs::write(&stub, "#!/bin/sh\nprintf '%s\\n' \"$@\" > arguments.part\nmv arguments.part arguments.txt\nwhile IFS= read -r line; do :; done\n").unwrap();
    std::fs::set_permissions(&stub, std::fs::Permissions::from_mode(0o755)).unwrap();
    let app = app_with(
        &[("rekall.claude.cli-path", stub.to_str().unwrap()), ("rekall.run-queue.tick-seconds", "1")],
        StartOptions { no_restart: true, ..StartOptions::default() },
    )
    .await;
    let folder = tempfile::tempdir().unwrap();
    let task = a_task_with_folder(&app, folder.path()).await;

    let queued = app.post("/api/run-queue/runs", json!({
        "taskId": task, "claudeOptions": { "model": "claude-example-7[1m]", "effort": "High" }
    })).await;

    assert_eq!(queued.status, 200, "{}", queued.text);
    assert_eq!(queued.body["items"][0]["claudeOptions"], json!({ "model": "claude-example-7[1m]", "effort": "high" }));
    let arguments = folder.path().join("arguments.txt");
    await_until(10, || async { arguments.exists() }).await;
    let passed = std::fs::read_to_string(&arguments).unwrap();
    assert_contains!(passed, "--model\nclaude-example-7[1m]\n", "--effort\nhigh\n");
    app.post("/api/run-queue/stop", json!({})).await;
    close_live_terminals(&app).await;
    app.stop().await;
}

#[tokio::test]
async fn invalid_provider_options_do_not_enqueue_or_arm() {
    let q = queue_app().await;
    let task = q.task("report-builder", "Report builder").await;
    let bad_model = q.app.post("/api/run-queue/items", json!({
        "taskId": task, "provider": "CODEX", "codexOptions": { "model": "--help" }
    })).await;
    assert_eq!(bad_model.status, 400);
    assert!(bad_model.detail().contains("Codex model"));
    let bad_effort = q.app.post("/api/run-queue/runs", json!({
        "taskId": task, "provider": "CODEX", "codexOptions": { "effort": "high\"model" }
    })).await;
    assert_eq!(bad_effort.status, 400);
    assert!(bad_effort.detail().contains("Codex reasoning effort"));
    let wrong_provider = q.app.post("/api/run-queue/runs", json!({
        "taskId": task, "codexOptions": { "effort": "high" }
    })).await;
    assert_eq!(wrong_provider.status, 400);
    for (path, provider, claude_options) in [
        ("/api/run-queue/items", "CLAUDE", json!({ "model": "--help" })),
        ("/api/run-queue/runs", "CLAUDE", json!({ "effort": "extreme" })),
        ("/api/run-queue/runs", "CLAUDE", json!({ "model": " " })),
        ("/api/run-queue/runs", "CODEX", json!({})),
        ("/api/run-queue/items", "CLAUDE", json!({ "skipPermissions": true })),
    ] {
        assert_eq!(q.app.post(path, json!({
            "taskId": task, "provider": provider, "claudeOptions": claude_options
        })).await.status, 400, "{provider} options {claude_options}");
    }
    assert_eq!(q.app.post("/api/run-queue/items", json!({ "taskId": task, "provider": "OTHER" })).await.status, 400);
    assert_eq!(q.queue_state().await, "IDLE");
    assert_eq!(q.queue().await["items"], json!([]));

    let added = q.app.post("/api/run-queue/items", json!({ "taskId": task, "provider": "CODEX" })).await;
    assert_eq!(added.status, 200);
    assert_eq!(added.str("state"), "IDLE");
    assert_eq!(added.body["items"][0]["provider"], "CODEX");
    assert_eq!(added.body["items"][0]["codexOptions"], json!({ "model": null, "effort": null, "skipPermissions": false }));
    q.tear_down().await;
}

#[tokio::test]
async fn the_queue_refuses_a_duplicate_task_an_empty_start_a_past_time_and_a_silly_ceiling() {
    let q = queue_app().await;
    assert_eq!(q.app.post("/api/run-queue/start", json!({})).await.status, 409);

    let task = q.task("report-builder", "Report builder").await;
    q.enqueue(&task).await;
    assert_eq!(q.app.post("/api/run-queue/items", json!({ "taskId": task })).await.status, 409);

    let past = Instant::now().minus(chrono::TimeDelta::hours(1));
    assert_eq!(q.app.post("/api/run-queue/start", json!({ "startAt": past.to_string() })).await.status, 400);

    assert_eq!(q.app.put("/api/run-queue/settings", json!({ "ceilingPercent": 140 })).await.status, 400);
    q.tear_down().await;
}

#[tokio::test]
async fn waiting_items_reorder_among_themselves_and_settled_ones_clear() {
    let q = queue_app().await;
    let first = q.task("first", "First").await;
    let second = q.task("second", "Second").await;
    q.enqueue(&first).await;
    q.enqueue(&second).await;

    let second_item = q.item(1).await["id"].as_str().unwrap().to_string();
    let moved = q.app.put(&format!("/api/run-queue/items/{second_item}/position"), json!({ "index": 0 })).await;
    assert_eq!(moved.get("items")[0]["taskId"], json!(second));

    q.app
        .execute("UPDATE run_queue_item SET state = 'FINISHED' WHERE task_id = ?", vec![support::uuid_value(&first)])
        .await;
    let cleared = q.app.post("/api/run-queue/clear", json!({})).await;
    assert_eq!(cleared.get("items").as_array().unwrap().len(), 1);
    q.tear_down().await;
}

#[tokio::test]
async fn planning_session_run_in_queue_closes_plan_and_launches_worker_with_saved_options() {
    let stubs = tempfile::tempdir().unwrap();
    let stub = stubs.path().join("fake-claude-handoff.sh");
    std::fs::write(
        &stub,
        "#!/bin/sh\nprintf '%s\\n' \"$@\" > arguments.part\nmv arguments.part arguments.txt\nwhile IFS= read -r line; do :; done\n",
    )
    .unwrap();
    std::fs::set_permissions(&stub, std::fs::Permissions::from_mode(0o755)).unwrap();
    let app = app_with(
        &[
            ("rekall.claude.cli-path", stub.to_str().unwrap()),
            ("rekall.terminal.sweep-minutes", "60"),
            ("rekall.run-queue.tick-seconds", "1"),
            ("rekall.run-queue.settle-grace-seconds", "0"),
        ],
        StartOptions { no_restart: true, ..StartOptions::default() },
    )
    .await;
    let folder = tempfile::tempdir().unwrap();
    let task = a_task_with_folder(&app, folder.path()).await;
    app.a_step(&task, "Implement handoff", None).await;

    let plan = app.post(&format!("/api/tasks/{task}/terminals"), json!({ "mode": "PLAN" })).await;
    assert_eq!(plan.status, 201, "{}", plan.text);
    let plan_id = plan.str("id");
    assert_eq!(plan.get("mode"), &json!("PLAN"));
    assert_eq!(plan.get("worksSteps"), &json!(false));

    let stale = app
        .post(
            "/api/run-queue/runs",
            json!({
                "taskId": task,
                "planningSessionId": rekall_kernel::Id::random().to_string(),
                "claudeOptions": { "model": "claude-example-7[1m]", "effort": "High" }
            }),
        )
        .await;
    assert_eq!(stale.status, 409);
    assert_eq!(app.get("/api/run-queue").await.body["items"], json!([]));
    assert!(app.get(&format!("/api/terminals/{plan_id}")).await.status == 200);

    let arguments = folder.path().join("arguments.txt");
    let _ = std::fs::remove_file(&arguments);

    let queued = app
        .post(
            "/api/run-queue/runs",
            json!({
                "taskId": task,
                "planningSessionId": plan_id,
                "claudeOptions": { "model": "claude-example-7[1m]", "effort": "High" }
            }),
        )
        .await;
    assert_eq!(queued.status, 200, "{}", queued.text);
    assert_eq!(queued.str("state"), "RUNNING");
    assert_eq!(queued.body["items"][0]["claudeOptions"], json!({ "model": "claude-example-7[1m]", "effort": "high" }));

    await_until(15, || async {
        let live = app.get("/api/terminals").await.list();
        live.iter().any(|row| row["taskId"] == task && row["id"].as_str() != Some(plan_id.as_str()))
    })
    .await;
    await_until(10, || async {
        arguments.exists() && std::fs::read_to_string(&arguments).is_ok_and(|text| text.contains("claude-example-7[1m]"))
    })
    .await;
    let passed = std::fs::read_to_string(&arguments).unwrap();
    assert_contains!(passed, "--model\nclaude-example-7[1m]\n", "--effort\nhigh\n");

    app.post("/api/run-queue/stop", json!({})).await;
    close_live_terminals(&app).await;
    app.stop().await;
}

#[tokio::test]
async fn planning_session_add_only_closes_plan_and_keeps_idle_queue_waiting() {
    let q = queue_app().await;
    let planned = q.task("planned", "Planned").await;
    let working = q.task("working", "Working").await;

    let plan = q.app.post(&format!("/api/tasks/{planned}/terminals"), json!({ "mode": "PLAN" })).await;
    assert_eq!(plan.status, 201, "{}", plan.text);
    let plan_id = plan.str("id");

    let added = q
        .app
        .post(
            "/api/run-queue/items",
            json!({
                "taskId": planned,
                "planningSessionId": plan_id,
                "claudeOptions": { "model": "sonnet", "effort": "medium" }
            }),
        )
        .await;
    assert_eq!(added.status, 200, "{}", added.text);
    assert_eq!(added.str("state"), "IDLE");
    assert_eq!(added.body["items"][0]["state"], "QUEUED");
    assert_eq!(added.body["items"][0]["claudeOptions"], json!({ "model": "sonnet", "effort": "medium" }));
    assert!(q.terminal_on(&planned).await.is_none(), "the planning session closed before saving");

    let work = q.app.post(&format!("/api/tasks/{working}/terminals"), json!({ "mode": "WORK" })).await;
    assert_eq!(work.status, 201, "{}", work.text);
    let work_id = work.str("id");
    let refused = q
        .app
        .post("/api/run-queue/items", json!({ "taskId": working, "planningSessionId": work_id }))
        .await;
    assert_eq!(refused.status, 409);
    assert_eq!(q.terminal_on(&working).await.as_deref(), Some(work_id.as_str()));
    assert_eq!(q.queue().await["items"].as_array().unwrap().len(), 1);

    q.tear_down().await;
}
