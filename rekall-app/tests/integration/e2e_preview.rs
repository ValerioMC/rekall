//! Live frontend preview endpoints and MCP sharing, end to end.

mod support;

use serde_json::json;
use support::app;

#[tokio::test]
async fn preview_lifecycle_over_http_and_mcp() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let project_id = app.a_project(&acme, "vega", "ACTIVE").await;
    let task_id = app.a_task(&project_id, "live-preview-ui").await;

    // Initially no preview is running for the task.
    let initial = app.get(&format!("/api/tasks/{task_id}/preview")).await;
    assert_eq!(initial.status, 200);
    assert!(initial.body.is_null(), "expected null when no preview is active");

    // Non-loopback URLs are refused with 400.
    let rejected = app
        .post(&format!("/api/tasks/{task_id}/preview"), json!({ "targetUrl": "https://example.com" }))
        .await;
    assert_eq!(rejected.status, 400);

    // Starting with a loopback URL launches an ephemeral proxy and returns its proxyUrl.
    let started = app
        .post(&format!("/api/tasks/{task_id}/preview"), json!({ "targetUrl": "http://localhost:5173" }))
        .await;
    assert_eq!(started.status, 200, "{}", started.text);
    let session = &started.body;
    assert_eq!(session["taskId"], task_id);
    assert_eq!(session["projectId"], project_id);
    assert_eq!(session["taskCode"], "VE-1");
    assert_eq!(session["targetUrl"], "http://localhost:5173");
    let proxy_url = session["proxyUrl"].as_str().expect("proxyUrl string");
    assert!(proxy_url.starts_with("http://127.0.0.1:"), "unexpected proxyUrl: {proxy_url}");
    assert_eq!(session["commentsSent"], 0);

    // GET /api/previews lists the active preview.
    let listed = app.get("/api/previews").await;
    assert_eq!(listed.status, 200);
    let items = listed.list();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["taskId"], task_id);
    assert_eq!(items[0]["proxyUrl"], proxy_url);

    // Submitting a comment with no live session returns 409 Conflict.
    let conflict = app
        .post(
            &format!("/api/tasks/{task_id}/preview/comments"),
            json!({
                "comment": "Change button color",
                "element": {
                    "selector": "#save",
                    "tag": "button",
                    "pageUrl": "/"
                }
            }),
        )
        .await;
    assert_eq!(conflict.status, 409, "{}", conflict.text);

    // DELETE stops the preview and returns 204.
    let deleted = app.delete(&format!("/api/tasks/{task_id}/preview")).await;
    assert_eq!(deleted.status, 204);

    let after_stop = app.get(&format!("/api/tasks/{task_id}/preview")).await;
    assert_eq!(after_stop.status, 200);
    assert!(after_stop.body.is_null());

    // Starting via MCP rekall_preview uses the exact same LocalPreviewHost visible over HTTP.
    let mcp_answer = app
        .call_tool("rekall_preview", json!({ "anchors": "task:VE-1", "url": "http://127.0.0.1:4173" }))
        .await;
    assert_contains!(mcp_answer, "http://127.0.0.1:");

    let via_http = app.get(&format!("/api/tasks/{task_id}/preview")).await;
    assert_eq!(via_http.status, 200);
    assert_eq!(via_http.body["targetUrl"], "http://127.0.0.1:4173");

    let stop_via_mcp = app
        .call_tool("rekall_preview", json!({ "anchors": "task:VE-1", "action": "stop" }))
        .await;
    assert_contains!(stop_via_mcp, "stopped");
    assert!(app.get(&format!("/api/tasks/{task_id}/preview")).await.body.is_null());
}
