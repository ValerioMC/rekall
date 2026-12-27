//! `RekallEndToEndTest`, part four: the checklist a session works through, the review line of a
//! stepless task, and the event stream an open console follows.

mod support;

use serde_json::json;
use support::{app, uuid_value};

#[tokio::test]
async fn open_steps_reach_claude_in_full_done_steps_the_wrapup_covers_by_name_alone() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let aggregate = app.a_step(&task_id, "Aggregate the rows", Some("Somma per settimana, gruppo per progetto.")).await;
    app.a_step(&task_id, "Write the tests", Some("Un caso per settimana vuota e uno per settimana piena.")).await;

    app.patch(&format!("/api/steps/{aggregate}"), json!({ "done": true })).await;
    // Written after the tick, so the finished step is accounted for.
    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Le righe sono aggregate." })).await;

    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;

    assert_contains!(
        context,
        "- `steps`: 1 of 2 done, 1 open",
        "<steps done=\"1\" open=\"1\">",
        "- [x] Aggregate the rows",
        "- [ ] Write the tests",
        "Un caso per settimana vuota"
    );
    assert_lacks!(context, "Somma per settimana");
}

#[tokio::test]
async fn a_step_finished_after_the_last_wrapup_is_marked_and_gets_its_detail_back() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let early = app.a_step(&task_id, "Modello e migrazione", Some("Entita Report, changeset Liquibase.")).await;
    let late = app.a_step(&task_id, "Aggregazione delle righe", Some("Somma per settimana, gruppo per progetto.")).await;
    app.a_step(&task_id, "Scrivere i test", Some("Un caso per settimana vuota.")).await;

    app.patch(&format!("/api/steps/{early}"), json!({ "done": true })).await;
    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Il modello esiste." })).await;
    app.patch(&format!("/api/steps/{late}"), json!({ "done": true })).await;

    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;
    assert_contains!(
        context,
        "finished-since-wrapup=\"1\"",
        "- [x] Aggregazione delle righe  (finished since the wrapup was written)",
        "Somma per settimana, gruppo per progetto.",
        "- [x] Modello e migrazione\n"
    );
    assert_lacks!(context, "changeset Liquibase");

    app.call_tool(
        "rekall_wrapup",
        json!({ "anchors": "task:VE-1", "body": "Il modello esiste e le righe sono aggregate per settimana." }),
    )
    .await;

    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;
    assert_lacks!(context, "finished-since-wrapup", "finished since the wrapup was written", "Somma per settimana, gruppo per progetto.");
}

#[tokio::test]
async fn with_no_wrapup_yet_every_finished_step_is_marked_and_carries_its_detail() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let first = app.a_step(&task_id, "Modello", Some("Entita Report.")).await;
    let second = app.a_step(&task_id, "Endpoint", Some("POST /api/v1/reports.")).await;
    app.patch(&format!("/api/steps/{first}"), json!({ "done": true })).await;
    app.patch(&format!("/api/steps/{second}"), json!({ "done": true })).await;

    assert_contains!(
        app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await,
        "finished-since-wrapup=\"2\"",
        "Entita Report.",
        "POST /api/v1/reports."
    );
}

#[tokio::test]
async fn a_task_with_no_steps_carries_no_steps_block() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    app.a_task(&project_id, "report-builder").await;

    assert_lacks!(app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await, "<steps", "`steps`");
}

#[tokio::test]
async fn a_draft_step_is_the_creation_default_is_kept_off_the_sessions_checklist_and_promotes_to_open() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    let created = app
        .post(&format!("/api/tasks/{task_id}/steps"), json!({ "title": "Aggregate the rows", "bodyMarkdown": "Somma per settimana." }))
        .await;
    assert_eq!(created.str("state"), "DRAFT", "a step is born a draft");
    let step_id = created.str("id");

    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;
    assert_lacks!(context, "<steps", "Somma per settimana");
    assert_contains!(context, "- `drafts`: 1 not yet promoted to the checklist");

    assert_contains!(
        app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "running" })).await,
        "still a draft"
    );

    app.patch(&format!("/api/steps/{step_id}"), json!({ "draft": false })).await;

    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;
    assert_contains!(context, "<steps done=\"0\" open=\"1\">", "- [ ] Aggregate the rows", "Somma per settimana.");
    assert_lacks!(context, "`drafts`");
}

#[tokio::test]
async fn an_open_step_returns_to_draft_a_claimed_one_does_not() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let step_id = app.a_step(&task_id, "Aggregate the rows", None).await;

    let back_to_draft = app.patch(&format!("/api/steps/{step_id}"), json!({ "draft": true })).await;
    assert_eq!(back_to_draft.str("state"), "DRAFT");

    app.patch(&format!("/api/steps/{step_id}"), json!({ "draft": false })).await;
    app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "claimed" })).await;

    let refused = app.patch(&format!("/api/steps/{step_id}"), json!({ "draft": true })).await;
    assert!((400..500).contains(&refused.status));
}

#[tokio::test]
async fn steps_are_appended_reordered_and_renumbered_when_one_is_removed() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let first = app.a_step(&task_id, "First", None).await;
    app.a_step(&task_id, "Second", None).await;
    let third = app.a_step(&task_id, "Third", None).await;

    assert_eq!(app.labels_of_steps(&task_id).await, ["First", "Second", "Third"]);

    let reordered = app.post(&format!("/api/steps/{third}/move"), json!({ "position": 0 })).await.list();
    let titles: Vec<&str> = reordered.iter().map(|s| s["title"].as_str().unwrap()).collect();
    assert_eq!(titles, ["Third", "First", "Second"]);

    app.delete(&format!("/api/steps/{first}")).await;

    assert_eq!(app.labels_of_steps(&task_id).await, ["Third", "Second"]);
    let positions: Vec<i64> = app
        .query("SELECT position FROM task_step WHERE task_id = ? ORDER BY position", vec![uuid_value(&task_id)])
        .await
        .iter()
        .map(|row| row.try_get_by_index::<i64>(0).unwrap())
        .collect();
    assert_eq!(positions, [0, 1], "dense from zero, with no gap where the deleted one was");
}

#[tokio::test]
async fn moving_a_step_past_the_end_of_the_list_puts_it_at_the_end() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let first = app.a_step(&task_id, "First", None).await;
    app.a_step(&task_id, "Second", None).await;

    app.post(&format!("/api/steps/{first}/move"), json!({ "position": 99 })).await;

    assert_eq!(app.labels_of_steps(&task_id).await, ["Second", "First"]);
}

#[tokio::test]
async fn a_step_is_ticked_without_carrying_its_title_or_its_detail() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let step_id = app.a_step(&task_id, "Write the tests", Some("Un caso per settimana vuota.")).await;

    let ticked = app.patch(&format!("/api/steps/{step_id}"), json!({ "done": true })).await;
    assert_eq!(ticked.get("done"), &json!(true));
    assert_eq!(ticked.str("title"), "Write the tests");
    assert_eq!(ticked.str("bodyMarkdown"), "Un caso per settimana vuota.");
    assert!(!ticked.get("doneAt").is_null(), "the flag and the moment are one fact");

    let reopened = app.patch(&format!("/api/steps/{step_id}"), json!({ "done": false })).await;
    assert_eq!(reopened.get("done"), &json!(false));
    assert!(reopened.get("doneAt").is_null(), "and it is cleared again when it reopens");
}

#[tokio::test]
async fn a_task_row_reports_how_much_of_its_checklist_is_done() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_task(&project_id, "retry-policy").await;
    let first = app.a_step(&task_id, "First", None).await;
    app.a_step(&task_id, "Second", None).await;
    app.patch(&format!("/api/steps/{first}"), json!({ "done": true })).await;

    let mut rows: Vec<String> = app
        .get("/api/tasks")
        .await
        .list()
        .iter()
        .map(|t| format!("{}={}/{}", t["code"].as_str().unwrap(), t["stepsDone"], t["stepCount"]))
        .collect();
    rows.sort();
    assert_eq!(rows, ["VE-1=1/2", "VE-2=0/0"]);
}

#[tokio::test]
async fn deleting_a_task_takes_its_checklist_with_it() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_step(&task_id, "First", None).await;
    app.a_step(&task_id, "Second", None).await;

    app.delete(&format!("/api/tasks/{task_id}")).await;

    assert_eq!(app.count("SELECT COUNT(*) FROM task_step", vec![]).await, 0);
}

#[tokio::test]
async fn a_step_with_no_title_or_with_a_detail_the_size_of_a_document_is_refused() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    let untitled = app.post(&format!("/api/tasks/{task_id}/steps"), json!({ "title": "   ", "bodyMarkdown": null })).await;
    assert_eq!(untitled.status, 400);

    let too_much = app
        .post(&format!("/api/tasks/{task_id}/steps"), json!({ "title": "Too much", "bodyMarkdown": "x".repeat(20_001) }))
        .await;
    assert_contains!(too_much.detail(), "capped at 20000 characters", "a task of its own");

    assert_eq!(app.count("SELECT COUNT(*) FROM task_step", vec![]).await, 0);
}

// --- Live steps

#[tokio::test]
async fn marking_a_step_running_shows_it_as_in_progress_on_the_next_load() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_step(&task_id, "Aggregate the rows", Some("Somma per settimana.")).await;
    app.a_step(&task_id, "Write the tests", None).await;

    assert_contains!(
        app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "running" })).await,
        "is now `running`",
        "Next open step: 2 \"Write the tests\""
    );
    assert_contains!(
        app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await,
        "<steps done=\"0\" open=\"2\" running=\"1\">",
        "- [ ] Aggregate the rows  (in progress)",
        "Somma per settimana."
    );
}

#[tokio::test]
async fn a_claimed_step_is_finished_work_waiting_for_the_console_to_accept_it() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let first = app.a_step(&task_id, "Aggregate the rows", Some("Somma per settimana.")).await;
    app.a_step(&task_id, "Write the tests", None).await;

    app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "running" })).await;
    assert_contains!(
        app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "claimed" })).await,
        "is now `claimed`",
        "Write the wrapup"
    );
    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Le righe sono aggregate." })).await;

    assert_contains!(
        app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await,
        "<steps done=\"1\" open=\"1\" awaiting-review=\"1\">",
        "- [x] Aggregate the rows  (claimed, waiting for the console to accept it)"
    );

    let rows: Vec<String> =
        app.get("/api/tasks").await.list().iter().map(|t| format!("{}={}", t["code"].as_str().unwrap(), t["stepsDone"])).collect();
    assert_eq!(rows, ["VE-1=0"]);

    app.patch(&format!("/api/steps/{first}"), json!({ "done": true })).await;
    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;
    assert_contains!(context, "<steps done=\"1\" open=\"1\">");
    assert_lacks!(context, "awaiting-review");
}

#[tokio::test]
async fn a_session_cannot_mark_a_step_done_only_claimed() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_step(&task_id, "Aggregate the rows", None).await;

    assert_contains!(
        app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "done" })).await,
        "Marked `claimed`, not done",
        "cannot tick the last box"
    );
    assert_contains!(
        app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await,
        "awaiting-review=\"1\"",
        "(claimed, waiting for the console to accept it)"
    );
    assert_eq!(app.get("/api/tasks").await.list()[0]["stepsDone"], json!(0));
}

#[tokio::test]
async fn a_step_reference_that_matches_nothing_is_refused_with_the_list() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_step(&task_id, "Aggregate the rows", None).await;

    assert_contains!(
        app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "7", "state": "running" })).await,
        "There is no step 7"
    );
    assert_contains!(
        app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "nope", "state": "running" })).await,
        "No step matches 'nope'",
        "1. Aggregate the rows"
    );
}

#[tokio::test]
async fn a_step_claimed_before_the_wrapup_stays_covered_when_the_console_ticks_it_later() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let first = app.a_step(&task_id, "Aggregate the rows", Some("Somma per settimana.")).await;
    app.a_step(&task_id, "Write the tests", None).await;

    app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "claimed" })).await;
    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Le righe sono aggregate." })).await;
    app.patch(&format!("/api/steps/{first}"), json!({ "done": true })).await;

    assert_lacks!(
        app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await,
        "finished-since-wrapup",
        "finished since the wrapup was written",
        "Somma per settimana."
    );
}

#[tokio::test]
async fn a_step_moved_over_mcp_reaches_an_open_console_over_the_event_stream() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_step(&task_id, "Aggregate the rows", None).await;

    let mut lines = app.open_stream().await;
    lines.await_line("event:open", 5).await;

    app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "running" })).await;

    assert_eq!(lines.await_line("event:steps", 5).await, "event:steps");
    let data = lines.await_line("data:", 5).await;
    assert_contains!(data, &task_id, "\"state\":\"RUNNING\"");
}

#[tokio::test]
async fn two_steps_claimed_over_mcp_agree_in_the_replies_the_checklist_endpoint_and_the_stream() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_step(&task_id, "Aggregate the rows", None).await;
    app.a_step(&task_id, "Write the tests", None).await;

    let mut lines = app.open_stream().await;
    lines.await_line("event:open", 5).await;

    let first = app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "claimed" })).await;
    let second = app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "2", "state": "claimed" })).await;
    assert_contains!(first, "is now `claimed`");
    assert_contains!(second, "is now `claimed`");

    let stored = app.get(&format!("/api/tasks/{task_id}/steps")).await.list();
    let states: Vec<&str> = stored.iter().map(|step| step["state"].as_str().unwrap_or("null")).collect();
    assert_eq!(states, ["CLAIMED", "CLAIMED"], "manual approval keeps both claims waiting for review");

    lines.await_line("event:steps", 5).await;
    let after_first: serde_json::Value = serde_json::from_str(lines.await_line("data:", 5).await.trim_start_matches("data:")).unwrap();
    lines.await_line("event:steps", 5).await;
    let after_second: serde_json::Value = serde_json::from_str(lines.await_line("data:", 5).await.trim_start_matches("data:")).unwrap();
    assert_eq!(after_first["taskId"], json!(task_id));
    assert_eq!(after_first["steps"][0]["state"], "CLAIMED");
    assert_eq!(after_first["steps"][1]["state"], "OPEN");
    assert_eq!(after_second["steps"], json!(stored), "the last frame is the persisted checklist");
}

#[tokio::test]
async fn a_note_written_over_mcp_reaches_an_open_console_over_the_event_stream() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    let mut lines = app.open_stream().await;
    lines.await_line("event:open", 5).await;

    app.call_tool("rekall_note", json!({ "anchors": "task:VE-1", "title": "a.md", "body": "b" })).await;

    assert_eq!(lines.await_line("event:note", 5).await, "event:note");
    let data = lines.await_line("data:", 5).await;
    let document_id = app.documents_on(&task_id).await[0]["id"].as_str().unwrap().to_string();
    assert_eq!(data, format!("data:{{\"taskId\":\"{task_id}\",\"documentId\":\"{document_id}\"}}"));
}

// --- Task-scoped review line (stepless tasks)

#[tokio::test]
async fn a_claude_authored_wrapup_claims_a_task_that_has_no_checklist() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Lo stato corrente." })).await;

    let task = app.get_task(&task_id).await;
    assert_eq!(task["reviewActive"], json!(true));
    assert_eq!(task["reviewState"], "CLAIMED");
    assert!(!task["claimedAt"].is_null());
}

#[tokio::test]
async fn a_hand_written_wrapup_is_the_reviewers_correction_so_it_does_not_claim_the_task() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    app.put(&format!("/api/tasks/{task_id}/wrapup"), json!({ "bodyMarkdown": "Scritto a mano." })).await;

    assert_eq!(app.get_task(&task_id).await["reviewState"], "OPEN");
}

#[tokio::test]
async fn the_console_accepts_a_stepless_task_and_cannot_accept_it_twice() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    let accepted = app.review(&task_id, json!({ "reviewState": "DONE" })).await;
    assert_eq!(accepted.status, 200);
    assert_eq!(accepted.str("reviewState"), "DONE");
    assert!(!accepted.get("acceptedAt").is_null());

    assert_eq!(app.review(&task_id, json!({ "reviewState": "DONE" })).await.status, 400, "a second accept has nothing to do and says so");
}

#[tokio::test]
async fn sending_a_stepless_task_back_reopens_it_and_a_note_in_the_request_is_no_longer_kept() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Lo stato." })).await;

    let sent_back = app.review(&task_id, json!({ "reviewState": "OPEN", "note": "la colonna export e' ancora sbagliata" })).await;

    assert_eq!(sent_back.status, 200);
    assert_eq!(sent_back.str("reviewState"), "OPEN");
    assert!(sent_back.get("claimedAt").is_null());
    assert_lacks!(
        app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await,
        "la colonna export e' ancora sbagliata"
    );
}

#[tokio::test]
async fn adding_a_checklist_retires_the_task_level_review_line() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Lo stato." })).await;

    app.a_step(&task_id, "Aggregate the rows", None).await;

    assert_eq!(app.get_task(&task_id).await["reviewActive"], json!(false));
    assert_eq!(app.review(&task_id, json!({ "reviewState": "DONE" })).await.status, 400);
}

#[tokio::test]
async fn the_review_endpoint_refuses_the_two_states_nothing_outside_the_system_may_set() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    assert_eq!(app.review(&task_id, json!({ "reviewState": "RUNNING" })).await.status, 400);
    assert_eq!(app.review(&task_id, json!({ "reviewState": "CLAIMED" })).await.status, 400);
}

#[tokio::test]
async fn a_stepless_task_accepted_in_the_console_reaches_an_open_console_over_the_event_stream() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    let mut lines = app.open_stream().await;
    lines.await_line("event:open", 5).await;
    app.review(&task_id, json!({ "reviewState": "DONE" })).await;

    assert_eq!(lines.await_line("event:task-review", 5).await, "event:task-review");
    assert_contains!(lines.await_line("data:", 5).await, &task_id, "\"reviewState\":\"DONE\"");
}

#[tokio::test]
async fn a_wrapup_written_and_then_deleted_reaches_an_open_console_over_the_event_stream() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;

    let mut lines = app.open_stream().await;
    lines.await_line("event:open", 5).await;

    app.call_tool("rekall_wrapup", json!({ "anchors": "task:VE-1", "body": "Lo stato corrente." })).await;

    assert_eq!(lines.await_line("event:wrapup", 5).await, "event:wrapup");
    assert_contains!(lines.await_line("data:", 5).await, &task_id, "Lo stato corrente.", "\"writtenBy\":\"CLAUDE\"", "\"deleted\":false");

    app.delete(&format!("/api/tasks/{task_id}/wrapup")).await;

    assert_eq!(lines.await_line("event:wrapup", 5).await, "event:wrapup");
    assert_contains!(lines.await_line("data:", 5).await, &task_id, "\"deleted\":true");
}

#[tokio::test]
async fn the_provider_of_a_session_is_saved_on_the_step_that_opens_it_and_refused_anywhere_else() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    app.a_step(&task_id, "Aggregate the rows", None).await;
    let opener = app.a_step(&task_id, "Write the tests", None).await;
    let joiner = app.a_step(&task_id, "Document it", None).await;
    app.patch(&format!("/api/steps/{opener}/session"), json!({ "startsSession": true })).await;

    let chosen = app.patch(&format!("/api/steps/{opener}/session-provider"), json!({ "provider": "CLAUDE" })).await;
    let refused = app.patch(&format!("/api/steps/{joiner}/session-provider"), json!({ "provider": "CLAUDE" })).await;
    let missing = app.patch(&format!("/api/steps/{opener}/session-provider"), json!({})).await;

    assert_eq!(chosen.status, 200);
    assert_eq!(chosen.list().iter().map(|step| step["sessionProvider"].clone()).collect::<Vec<_>>(), [json!(null), json!("CLAUDE"), json!(null)]);
    assert_eq!(refused.status, 400);
    assert_contains!(refused.detail(), "joins the session above");
    assert_eq!(missing.status, 400);
}

#[tokio::test]
async fn a_planned_step_keeps_its_guide_for_the_developer_and_sends_only_its_detail_to_the_session() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    app.a_task(&project_id, "report-builder").await;
    app.put("/api/developer-profile", json!({ "role": "Backend architect", "learning": "Vue 3 reactivity" })).await;

    app.call_tool(
        "rekall_propose_step",
        json!({ "anchors": "task:VE-1", "title": "Aggregate the rows", "guide": "Totals feed the report header.", "detail": "Sum by month in `report.rs`." }),
    )
    .await;
    app.call_tool("rekall_edit_step", json!({ "anchors": "task:VE-1", "step": "1", "guide": "Monthly totals feed the header." })).await;

    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;
    let read = app.call_tool("rekall_read_steps", json!({ "anchors": "task:VE-1" })).await;
    assert_contains!(context, "<developer>", "Backend architect", "Sum by month in `report.rs`.");
    assert_lacks!(context, "feed the header");
    assert_contains!(read, "<guide>\nMonthly totals feed the header.\n</guide>", "<detail>\nSum by month in `report.rs`.\n</detail>");
}

#[tokio::test]
async fn the_console_reads_and_saves_the_profile_and_a_steps_guide() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "report-builder").await;
    let step_id = app.a_step(&task_id, "Aggregate the rows", Some("Sum by month.")).await;

    let empty = app.get("/api/developer-profile").await;
    let saved = app.put("/api/developer-profile", json!({ "role": "  Backend architect ", "familiarWith": "Java, SQL" })).await;
    let too_long = app.put("/api/developer-profile", json!({ "role": "r".repeat(201) })).await;
    let patched = app.patch(&format!("/api/steps/{step_id}"), json!({ "guideMarkdown": "Totals feed the header." })).await;

    assert_eq!(empty.body, json!({ "role": "", "familiarWith": "", "learning": "", "preferences": "" }));
    assert_eq!(saved.body, json!({ "role": "Backend architect", "familiarWith": "Java, SQL", "learning": "", "preferences": "" }));
    assert_eq!(too_long.status, 400, "{}", too_long.text);
    assert_eq!(app.get("/api/developer-profile").await.body["role"], "Backend architect");
    assert_eq!(patched.body["guideMarkdown"], "Totals feed the header.");
    assert_eq!(patched.body["bodyMarkdown"], "Sum by month.");
}

#[tokio::test]
async fn a_step_a_session_plans_names_its_languages_and_frameworks_and_is_refused_without_them() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    app.a_task(&vega, "report-builder").await;
    for place in [json!({ "language": "Rust" }), json!({ "language": "Rust", "framework": "Axum" })] {
        let mut principle = json!({ "topic": "Errors", "title": "How a failure travels", "body": "As a value." });
        principle.as_object_mut().unwrap().extend(place.as_object().unwrap().clone());
        app.call_tool("rekall_principle", principle).await;
    }
    let sets = app.get("/api/principle-sets").await.body;
    let followed: Vec<&serde_json::Value> = sets.as_array().unwrap().iter().filter(|set| set["general"] == false).map(|set| &set["id"]).collect();
    app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": followed })).await;

    let unnamed = app.call_tool("rekall_propose_step", json!({ "anchors": "task:VE-1", "title": "Serve the report" })).await;
    assert_contains!(unnamed, "Missing on: 'Serve the report'", "This project follows: Rust, Rust/Axum.", "Nothing was written.");

    app.call_tool("rekall_propose_step", json!({ "anchors": "task:VE-1", "title": "Serve the report", "principles": ["axum", "Rust"] })).await;
    let read = app.call_tool("rekall_read_steps", json!({ "anchors": "task:VE-1" })).await;
    assert_contains!(read, "## Step 1 (open): Serve the report\nLanguages and frameworks: Rust, Rust/Axum\n");

    app.call_tool("rekall_edit_step", json!({ "anchors": "task:VE-1", "step": "1", "principles": [] })).await;
    assert_lacks!(app.call_tool("rekall_read_steps", json!({ "anchors": "task:VE-1" })).await, "Languages and frameworks");

    let listed = app.get("/api/steps").await.body;
    let step = format!("/api/steps/{}", listed[0]["id"].as_str().unwrap());
    let edited = app.patch(&step, json!({ "principles": ["Rust/Axum"] })).await;
    let unknown = app.patch(&step, json!({ "principles": ["Cobol"] })).await;
    app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "running" })).await;
    let running = app.patch(&step, json!({ "principles": [] })).await;
    let titled = app.patch(&step, json!({ "title": "Serve every report" })).await;

    assert_eq!(edited.body["principles"], json!(["Rust/Axum"]), "{}", edited.text);
    assert_eq!(unknown.status, 400, "{}", unknown.text);
    assert_eq!(running.status, 409, "{}", running.text);
    assert_contains!(running.text, "its languages and frameworks are fixed");
    assert_eq!(titled.body["principles"], json!(["Rust/Axum"]), "{}", titled.text);
}
