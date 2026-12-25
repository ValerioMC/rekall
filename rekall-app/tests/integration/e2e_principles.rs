//! Coding principles, end to end: a set written in the console, adopted whole in one project and
//! picked from in another, corrected once, read back in both contexts, then deleted.

mod support;

use serde_json::{json, Value};
use support::{app, id, App};

async fn context(app: &App, anchors: &str) -> String {
    app.call_tool("rekall_context", json!({ "anchors": anchors })).await
}

#[tokio::test]
async fn a_shared_principle_is_corrected_once_for_every_project_that_uses_it() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    let orion = app.a_project(&acme, "orion", "ACTIVE").await;
    app.a_task(&vega, "ingest").await;

    let set = app.post("/api/principle-sets", json!({ "name": "Rust application", "description": "How services are written." })).await;
    assert_eq!(set.status, 201, "{}", set.text);
    let set_id = id(&set);
    let principles = format!("/api/principle-sets/{set_id}/principles");
    let modules = id(&app.post(&principles, json!({ "title": "How to divide modules", "bodyMarkdown": "One per domain." })).await);
    app.post(&principles, json!({ "title": "How to define a method", "bodyMarkdown": "Refuse early." })).await;

    let adopted = app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": [set_id] })).await;
    assert_eq!(adopted.status, 200, "{}", adopted.text);
    let picked = app.put(&format!("/api/projects/{orion}/principles/adoption"), json!({ "principleIds": [modules] })).await;
    assert_eq!(picked.body["groups"][0]["origin"], json!({ "kind": "SET", "id": set_id, "name": "Rust application", "language": null, "adopted": false }));
    assert_eq!(picked.body["totalCharacters"], json!(15));

    let corrected = app.put(&format!("/api/principles/{modules}"), json!({ "bodyMarkdown": "One folder per domain." })).await;
    assert_eq!(corrected.status, 200, "{}", corrected.text);

    let task = context(&app, "task:VE-1").await;
    assert_contains!(task, "<principles count=\"2\">", "topic=\"Other\" language=\"Rust application\"", "One folder per domain.", "Refuse early.");
    let other = context(&app, "project:orion").await;
    assert_contains!(other, "<principles count=\"1\">", "One folder per domain.");
    assert_lacks!(other, "Refuse early.");

    let library = app.get("/api/principle-sets").await;
    let users: Vec<Value> = library.body[0]["usedBy"].as_array().unwrap().iter().map(|used| used["projectTitle"].clone()).collect();
    assert_eq!(users, [json!("vega"), json!("orion")]);

    let deleted = app.delete(&format!("/api/principle-sets/{set_id}")).await;
    assert_eq!(deleted.status, 204, "{}", deleted.text);
    assert_lacks!(context(&app, "task:VE-1").await, "<principles");
    assert_lacks!(context(&app, "project:orion").await, "<principles");
}

#[tokio::test]
async fn a_session_writes_a_principle_a_person_then_adopts() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    let draft = json!({ "language": "Rust", "framework": "Tauri", "topic": "Errors", "title": "How a command answers", "body": "Refuse early." });

    let written = app.call_tool("rekall_principle", draft.clone()).await;
    let library = app.get("/api/principle-sets").await;
    let tauri_id = library.body[1]["id"].clone();
    app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": [tauri_id] })).await;
    let own = json!({ "anchors": "project:vega", "topic": "Other", "title": "How to name a channel", "body": "By its source." });
    let own = app.call_tool("rekall_principle", own).await;

    assert_contains!(written, "added to the new framework \"Tauri\" of the new language \"Rust\", under Errors");
    assert_eq!(library.body[1]["principles"][0]["title"], json!("How a command answers"));
    assert_contains!(own, "added to `project:vega`");
    let applying = context(&app, "project:vega").await;
    assert_contains!(applying, "<principles count=\"2\">", "language=\"Rust\" framework=\"Tauri\"", "Refuse early.", "By its source.");

    assert_contains!(app.call_tool("rekall_principle", draft).await, "already exists");
    let replaced = json!({ "language": "Rust", "framework": "Tauri", "topic": "Readability", "title": "How a command answers", "body": "One job.", "replace": true });
    assert_contains!(app.call_tool("rekall_principle", replaced).await, "rewritten in the framework \"Tauri\" of \"Rust\", under Readability");
    let asked = json!({ "language": "Rust", "framework": "Tauri", "title": "how a command answers" });
    assert_contains!(app.call_tool("rekall_read_principles", asked).await, "One job.");
    assert_contains!(app.call_tool("rekall_read_principles", json!({})).await, "## Topics", "## Tauri, a framework of Rust");
    assert_contains!(context(&app, "project:vega").await, "One job.");
}

#[tokio::test]
async fn the_routes_refuse_what_the_caller_got_wrong() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    app.post("/api/principle-sets", json!({ "name": "Rust" })).await;
    let own = app.post(&format!("/api/projects/{vega}/principles"), json!({ "title": "How to name a channel" })).await;
    assert_eq!(own.status, 201, "{}", own.text);

    let blank = app.post("/api/principle-sets", json!({ "name": " " })).await;
    let taken = app.post("/api/principle-sets", json!({ "name": "rust" })).await;
    let unknown = app.put("/api/principles/00000000-0000-0000-0000-000000000000", json!({ "title": "Modules" })).await;
    let own_pick = app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "principleIds": [id(&own)] })).await;

    assert_eq!((blank.status, taken.status, unknown.status, own_pick.status), (400, 409, 404, 400));
}
