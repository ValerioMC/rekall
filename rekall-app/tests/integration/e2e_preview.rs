mod support;

use serde_json::{json, Value};
use support::{app, App};

#[tokio::test]
async fn publishes_a_static_draft_over_mcp_and_exposes_it_over_rest() {
    let app = app().await;
    let company = app.a_company("Acme").await;
    let project = app.a_project(&company, "vega", "ACTIVE").await;
    let task = app.a_task(&project, "mockup-review").await;
    let endpoint = format!("/api/tasks/{task}/preview");

    assert_eq!(
        app.get("/api/tasks/00000000-0000-0000-0000-000000000000/preview")
            .await
            .status,
        404
    );
    assert!(app.get(&endpoint).await.body.is_null());
    assert_eq!(
        app.post(&endpoint, json!({ "targetUrl": "http://localhost:5173" }))
            .await
            .status,
        405
    );
    assert_contains!(mockup_action(&app, "prepare").await, "Enable mockup review");
    assert_eq!(
        app.put(
            &format!("/api/projects/{project}"),
            json!({ "label": "vega", "title": "vega", "status": "ACTIVE", "companyId": company, "livePreview": true })
        )
        .await
        .status,
        200
    );

    let draft = app
        .folder
        .path()
        .join("db/previews")
        .join(&project)
        .join("tasks")
        .join(&task)
        .join("draft");
    let shared = app
        .folder
        .path()
        .join("db/previews")
        .join(&project)
        .join("shared");
    let answer = mockup_action(&app, "prepare").await;
    assert_contains!(answer, draft.to_str().unwrap());
    assert_contains!(answer, shared.to_str().unwrap());
    assert!(draft.is_dir() && shared.is_dir());
    assert!(app.get(&endpoint).await.body.is_null());

    let mut events = app.services().ctx.events.subscribe();
    std::fs::write(
        draft.join("index.html"),
        "<button id=save>Save settings</button>",
    )
    .unwrap();
    assert_contains!(mockup_action(&app, "publish").await, "Open mockup");
    let first = app.get(&endpoint).await.body;
    let browser = first["browserUrl"].as_str().unwrap();
    let first_revision = first["revision"].as_str().unwrap();
    assert_eq!(first["taskId"], task);
    assert_eq!(app.get("/api/previews").await.list(), vec![first.clone()]);
    assert_eq!(next_preview_event(&mut events)["action"], "started");
    let page = app
        .client
        .get(browser)
        .send()
        .await
        .unwrap()
        .text()
        .await
        .unwrap();
    assert_contains!(page, "Save settings");

    std::fs::write(draft.join("index.html"), "").unwrap();
    mockup_action(&app, "publish").await;
    assert_eq!(app.get(&endpoint).await.body, first);
    assert!(events.try_recv().is_err());

    std::fs::write(
        draft.join("index.html"),
        "<button id=save>Apply settings</button>",
    )
    .unwrap();
    assert_contains!(mockup_action(&app, "publish").await, "Open mockup");
    let second = app.get(&endpoint).await.body;
    let revision = second["revision"].as_str().unwrap();
    assert_ne!(revision, first_revision);
    assert_eq!(second["browserUrl"], browser);
    assert_eq!(next_preview_event(&mut events)["preview"], second);
    let page = app
        .client
        .get(browser)
        .send()
        .await
        .unwrap()
        .text()
        .await
        .unwrap();
    assert_contains!(page, "Apply settings");

    let refused = app.client.post(format!("{browser}/__rekall_preview/comments"))
        .header("Origin", browser)
        .json(&json!({
            "revision": revision,
            "comment": "Change button color",
            "element": { "selector": "#save", "tag": "button", "pageUrl": format!("/revisions/{revision}/index.html") }
        }))
        .send().await.unwrap();
    assert_eq!(refused.status(), 409);
    assert!(events.try_recv().is_err());

    assert_eq!(app.delete(&endpoint).await.status, 204);
    assert_eq!(next_preview_event(&mut events)["action"], "stopped");
    assert!(app.get(&endpoint).await.body.is_null());
    assert_contains!(mockup_action(&app, "publish").await, "Open mockup");
    assert_contains!(mockup_action(&app, "stop").await, "stopped");
    assert!(app.get(&endpoint).await.body.is_null());
}

async fn mockup_action(app: &App, action: &str) -> String {
    app.call_tool(
        "rekall_preview",
        json!({ "anchors": "task:VE-1", "action": action }),
    )
    .await
}

fn next_preview_event(
    events: &mut tokio::sync::broadcast::Receiver<rekall_core::events::PublishedEvent>,
) -> Value {
    let event = events.try_recv().unwrap();
    assert_eq!(event.name(), "preview-session");
    event.payload().clone()
}
