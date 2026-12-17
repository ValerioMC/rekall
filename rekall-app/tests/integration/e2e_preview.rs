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

#[tokio::test]
async fn approves_a_published_mockup_from_the_browser_and_lifts_the_claim_hold() {
    let app = app().await;
    let company = app.a_company("Acme").await;
    let project = app.a_project(&company, "vega", "ACTIVE").await;
    assert_eq!(
        app.put(
            &format!("/api/projects/{project}"),
            json!({ "label": "vega", "title": "vega", "status": "ACTIVE", "companyId": company, "livePreview": true })
        )
        .await
        .status,
        200
    );
    let task = app.a_task(&project, "mockup-approve").await;
    let created_step = app
        .post(&format!("/api/tasks/{task}/steps"), json!({ "title": "Approve mockup" }))
        .await;
    assert_eq!(created_step.status, 201);
    let step_id = created_step.body["id"].as_str().unwrap();
    assert_eq!(
        app.patch(&format!("/api/steps/{step_id}"), json!({ "draft": false }))
            .await
            .status,
        200
    );
    app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "running" })).await;

    let task_dir = app.folder.path().join("db/previews").join(&project).join("tasks").join(&task);
    let draft = task_dir.join("draft");
    let approved = task_dir.join("approved");
    mockup_action(&app, "prepare").await;
    std::fs::create_dir_all(draft.join("styles")).unwrap();
    std::fs::write(draft.join("index.html"), "<main id=v1>Published v1</main>").unwrap();
    std::fs::write(draft.join("styles/app.css"), "main { color: gold; }").unwrap();

    let mut events = app.services().ctx.events.subscribe();
    mockup_action(&app, "publish").await;
    let endpoint = format!("/api/tasks/{task}/preview");
    let first = app.get(&endpoint).await.body;
    let browser = first["browserUrl"].as_str().unwrap().to_owned();
    let first_rev = first["revision"].as_str().unwrap().to_owned();
    assert_eq!(next_preview_event(&mut events)["action"], "started");

    // Claiming while waiting is refused.
    let refused_claim = app
        .rpc(
            "tools/call",
            json!({ "name": "rekall_step", "arguments": { "anchors": "task:VE-1", "step": "1", "state": "claimed" } }),
        )
        .await;
    assert_contains!(refused_claim.to_string(), "waiting for approval");

    // Publish a second revision and then modify the draft WITHOUT publishing to prove approve writes the snapshot.
    std::fs::write(draft.join("index.html"), "<main id=v2>Published v2</main>").unwrap();
    std::fs::write(task_dir.join("comments.md"), "## Comment 1\n\nKeep the gold button.\n").unwrap();
    mockup_action(&app, "publish").await;
    let second = app.get(&endpoint).await.body;
    let second_rev = second["revision"].as_str().unwrap().to_owned();
    assert_eq!(next_preview_event(&mut events)["action"], "updated");
    std::fs::write(draft.join("index.html"), "<main id=unpublished>Unpublished draft</main>").unwrap();

    // Wrong origin is 403.
    let wrong_origin = app
        .client
        .post(format!("{browser}/__rekall_preview/approve"))
        .header("Origin", "http://evil.example")
        .json(&json!({ "revision": second_rev }))
        .send()
        .await
        .unwrap();
    assert_eq!(wrong_origin.status(), 403);

    // Stale revision is 409 and keeps the listener alive and task held.
    let stale = app
        .client
        .post(format!("{browser}/__rekall_preview/approve"))
        .header("Origin", &browser)
        .json(&json!({ "revision": first_rev }))
        .send()
        .await
        .unwrap();
    assert_eq!(stale.status(), 409);
    assert!(!approved.exists());

    // Approving the published revision exports snapshot + comments.md, lifts hold, and stops listener.
    let ok = app
        .client
        .post(format!("{browser}/__rekall_preview/approve"))
        .header("Origin", &browser)
        .json(&json!({ "revision": second_rev }))
        .send()
        .await
        .unwrap();
    assert_eq!(ok.status(), 200);
    let body: Value = ok.json().await.unwrap();
    assert_eq!(body["taskCode"], "VE-1");
    assert_eq!(body["revision"], second_rev);
    assert_eq!(body["approvedPath"], approved.to_str().unwrap());

    assert_eq!(next_preview_event(&mut events)["action"], "stopped");
    assert!(app.get(&endpoint).await.body.is_null());
    assert_contains!(std::fs::read_to_string(approved.join("index.html")).unwrap(), "Published v2");
    assert_eq!(std::fs::read_to_string(approved.join("styles/app.css")).unwrap(), "main { color: gold; }");
    assert_contains!(std::fs::read_to_string(approved.join("comments.md")).unwrap(), "Keep the gold button.");

    // Context now shows state="approved" with the approved path, and claiming step 1 succeeds.
    let context = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1" })).await;
    assert_contains!(context, "<mockup state=\"approved\"");
    assert_contains!(context, approved.to_str().unwrap());
    let claimed = app
        .call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "claimed" }))
        .await;
    assert_contains!(claimed, "claimed");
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
