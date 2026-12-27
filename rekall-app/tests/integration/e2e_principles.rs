//! Coding principles, end to end: a set written in the console, adopted whole in one project and
//! picked from in another, corrected once, read back in both contexts, then deleted.

mod support;

use serde_json::{json, Value};
use support::{a_git_repo_with_one_commit, app, id, App};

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
    let other = topic_id(&app, "Other").await;
    let modules = id(&app.post(&principles, json!({ "title": "How to divide modules", "bodyMarkdown": "One per domain.", "topicId": other })).await);
    app.post(&principles, json!({ "title": "How to define a method", "bodyMarkdown": "Refuse early.", "topicId": other })).await;

    let adopted = app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": [set_id] })).await;
    assert_eq!(adopted.status, 200, "{}", adopted.text);
    let picked = app.put(&format!("/api/projects/{orion}/principles/adoption"), json!({ "principleIds": [modules] })).await;
    assert_eq!(picked.body["groups"][0]["origin"], json!({ "kind": "SET", "id": set_id, "name": "Rust application", "language": null, "general": false, "adopted": false }));
    assert_eq!(picked.body["totalCharacters"], json!(15));

    let corrected = app.put(&format!("/api/principles/{modules}"), json!({ "bodyMarkdown": "One folder per domain." })).await;
    assert_eq!(corrected.status, 200, "{}", corrected.text);

    let task = context(&app, "task:VE-1").await;
    assert_contains!(task, "<principles count=\"2\">", "topic=\"Other\" language=\"Rust application\"", "One folder per domain.", "Refuse early.");
    let other = context(&app, "project:orion").await;
    assert_contains!(other, "<principles count=\"1\">", "One folder per domain.");
    assert_lacks!(other, "Refuse early.");

    let library = app.get("/api/principle-sets").await;
    let users: Vec<Value> = library.body[1]["usedBy"].as_array().unwrap().iter().map(|used| used["projectTitle"].clone()).collect();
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
    let tauri_id = library.body[2]["id"].clone();
    app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": [tauri_id] })).await;
    let own = json!({ "anchors": "project:vega", "topic": "Other", "title": "How to name a channel", "body": "By its source." });
    let own = app.call_tool("rekall_principle", own).await;

    assert_contains!(written, "added to the new framework \"Tauri\" of the new language \"Rust\", under Errors");
    assert_eq!(library.body[2]["principles"][0]["title"], json!("How a command answers"));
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
    let other = topic_id(&app, "Other").await;
    let own = app.post(&format!("/api/projects/{vega}/principles"), json!({ "title": "How to name a channel", "topicId": other })).await;
    assert_eq!(own.status, 201, "{}", own.text);
    let unfiled = app.post(&format!("/api/projects/{vega}/principles"), json!({ "title": "Without a topic" })).await;
    assert_eq!(unfiled.status, 400, "{}", unfiled.text);

    let blank = app.post("/api/principle-sets", json!({ "name": " " })).await;
    let taken = app.post("/api/principle-sets", json!({ "name": "rust" })).await;
    let unknown = app.put("/api/principles/00000000-0000-0000-0000-000000000000", json!({ "title": "Modules" })).await;
    let own_pick = app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "principleIds": [id(&own)] })).await;

    assert_eq!((blank.status, taken.status, unknown.status, own_pick.status), (400, 409, 404, 400));
}

fn assert_dated(principle: &Value) {
    assert!(principle["createdAt"].is_string() && principle["updatedAt"].is_string(), "{principle}");
}

async fn topic_id(app: &App, name: &str) -> Value {
    let topics = app.get("/api/principle-topics").await;
    let topic = topics.body.as_array().unwrap().iter().find(|topic| topic["name"] == name).unwrap();
    topic["id"].clone()
}

#[tokio::test]
async fn the_library_is_arranged_and_every_project_keeps_what_it_should() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    let rust = id(&app.post("/api/principle-sets", json!({ "name": "Rust" })).await);
    let tauri = id(&app.post("/api/principle-sets", json!({ "name": "Tauri" })).await);

    let moved = app.put(&format!("/api/principle-sets/{tauri}/parent"), json!({ "parentId": rust })).await;
    assert_eq!(moved.body["parentId"], json!(rust), "{}", moved.text);
    let framework = app.post("/api/principle-sets", json!({ "name": "REST interface", "parentId": rust })).await;
    assert_eq!(framework.status, 201, "{}", framework.text);

    let errors = topic_id(&app, "Errors").await;
    let principles = format!("/api/principle-sets/{rust}/principles");
    let left = id(&app.post(&principles, json!({ "title": "One assertion per test", "bodyMarkdown": "Only one.", "topicId": errors })).await);
    let security = id(&app.post("/api/principle-topics", json!({ "name": "Security" })).await);
    app.put(&format!("/api/principles/{left}"), json!({ "topicId": security })).await;
    let held = app.delete(&format!("/api/principle-topics/{security}")).await;
    let deleted = app.delete(&format!("/api/principle-topics/{security}?moveTo={}", errors.as_str().unwrap())).await;
    assert_eq!((held.status, deleted.status), (409, 204), "{} {}", held.text, deleted.text);
    let library = app.get("/api/principle-sets").await;
    assert_eq!(library.body[1]["principles"][0]["topicId"], errors);
    assert_dated(&library.body[1]["principles"][0]);

    let own = id(&app.post(&format!("/api/projects/{vega}/principles"), json!({ "title": "A channel is named after its source", "bodyMarkdown": "Named so.", "topicId": errors })).await);
    assert_dated(&app.get(&format!("/api/projects/{vega}/principles")).await.body["groups"][0]["principles"][0]);
    let into_rust = app.put(&format!("/api/principles/{own}"), json!({ "setId": rust })).await;
    assert_eq!(into_rust.body["projectId"], Value::Null, "{}", into_rust.text);
    assert_contains!(context(&app, "project:vega").await, "Named so.");

    let choice = json!({ "setIds": [rust], "leftOutIds": [left] });
    let chosen = app.put(&format!("/api/projects/{vega}/principles/adoption"), choice).await;
    assert_eq!(chosen.body["leftOutIds"], json!([left]), "{}", chosen.text);
    app.post(&principles, json!({ "title": "Added later", "bodyMarkdown": "It arrives.", "topicId": errors })).await;
    let applying = context(&app, "project:vega").await;
    assert_contains!(applying, "It arrives.", "Named so.");
    assert_lacks!(applying, "Only one.");
    let library = app.get("/api/principle-sets").await;
    assert_eq!(library.body[1]["principles"][0]["leftOutBy"][0]["projectTitle"], json!("vega"));

    let order: Vec<Value> = app.get("/api/principle-topics").await.body.as_array().unwrap().iter().rev().map(|topic| topic["id"].clone()).collect();
    let reordered = app.put("/api/principle-topics/order", json!({ "topicIds": order })).await;
    assert_eq!(reordered.body[0]["name"], json!("Other"), "{}", reordered.text);

    let holding = app.delete(&format!("/api/principle-sets/{rust}")).await;
    let nested = app.put(&format!("/api/principle-sets/{rust}/parent"), json!({ "parentId": rust })).await;
    let short_order = app.put("/api/principle-topics/order", json!({ "topicIds": [errors] })).await;
    let taken_topic = app.post("/api/principle-topics", json!({ "name": "errors" })).await;
    let blank_topic = app.post("/api/principle-topics", json!({ "name": " " })).await;
    let into_itself = app.delete(&format!("/api/principle-topics/{}?moveTo={}", errors.as_str().unwrap(), errors.as_str().unwrap())).await;
    let statuses = (holding.status, nested.status, short_order.status, taken_topic.status, blank_topic.status, into_itself.status);
    assert_eq!(statuses, (409, 400, 400, 409, 400, 400));
}

#[tokio::test]
async fn a_project_downloads_what_it_follows_as_one_file() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    let orion = app.a_project(&acme, "orion", "ACTIVE").await;
    let errors = topic_id(&app, "Errors").await;
    let rust = id(&app.post("/api/principle-sets", json!({ "name": "Rust", "description": "Any Rust code." })).await);
    let principle = json!({ "title": "Return errors as values", "bodyMarkdown": "Use Result.", "topicId": errors });
    app.post(&format!("/api/principle-sets/{rust}/principles"), principle).await;
    app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": [rust] })).await;

    let file = app.get(&format!("/api/projects/{vega}/principles/file")).await;
    let nothing = app.get(&format!("/api/projects/{orion}/principles/file")).await;
    let unknown = app.get("/api/projects/00000000-0000-0000-0000-000000000000/principles/file").await;

    assert_eq!(file.status, 200, "{}", file.text);
    assert_eq!(file.headers["content-type"], "application/json");
    assert_eq!(file.headers["content-disposition"], "attachment; filename=\"vega-principles.json\"");
    assert_contains!(file.text, "{\n  \"format\": \"rekall-principles\",\n  \"version\": 1,");
    let expected = json!([{
        "language": "Rust",
        "framework": null,
        "description": "Any Rust code.",
        "filePatterns": ["*.rs"],
        "use": "WHOLE",
        "principles": [{ "topic": "Errors", "title": "Return errors as values", "bodyMarkdown": "Use Result.", "leftOut": false }],
    }]);
    assert_eq!(file.body["sources"], expected);
    assert_eq!(file.body["project"], json!({ "label": "vega", "title": "vega" }));
    assert_eq!((nothing.status, unknown.status), (409, 404), "{} {}", nothing.text, unknown.text);
    assert_contains!(nothing.text, "nothing to export");
}

async fn a_filled_project(app: &App) -> Value {
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    let persistence = id(&app.post("/api/principle-topics", json!({ "name": "Persistence", "hint": "Tables and indexes" })).await);
    let errors = topic_id(app, "Errors").await;
    let rust = id(&app.post("/api/principle-sets", json!({ "name": "Rust", "description": "Any Rust code." })).await);
    let axum = id(&app.post("/api/principle-sets", json!({ "name": "Axum", "parentId": rust })).await);
    let sql = id(&app.post("/api/principle-sets", json!({ "name": "SQL" })).await);
    let mut ids = Vec::new();
    for (set, title, topic) in [
        (&rust, "Return errors", &errors),
        (&rust, "Left out", &errors),
        (&axum, "Map errors once", &errors),
        (&sql, "Index every key", &json!(persistence)),
        (&sql, "Not picked", &json!(persistence)),
    ] {
        let principle = json!({ "title": title, "bodyMarkdown": format!("{title}, always."), "topicId": topic });
        ids.push(id(&app.post(&format!("/api/principle-sets/{set}/principles"), principle).await));
    }
    app.post(&format!("/api/projects/{vega}/principles"), json!({ "title": "Our crates", "bodyMarkdown": "One layer each.", "topicId": errors })).await;
    let choice = json!({ "setIds": [rust, axum], "principleIds": [ids[3]], "leftOutIds": [ids[1]] });
    let chosen = app.put(&format!("/api/projects/{vega}/principles/adoption"), choice).await;
    assert_eq!(chosen.status, 200, "{}", chosen.text);
    json!(vega)
}

fn principles_block(context: &str) -> &str {
    let start = context.find("<principles").unwrap();
    let end = context.find("</principles>").unwrap();
    &context[start..end]
}

#[tokio::test]
async fn a_projects_principles_travel_to_another_rekall() {
    let (first, second) = tokio::join!(app(), app());
    let vega = a_filled_project(&first).await;
    let file = first.get(&format!("/api/projects/{}/principles/file", vega.as_str().unwrap())).await;
    let globex = second.a_company("Globex").await;
    let orion = second.a_project(&globex, "orion", "ACTIVE").await;
    let route = format!("/api/projects/{orion}/principles");

    let preview = second.post(&format!("{route}/import/preview"), json!({ "file": file.text })).await;
    let untouched = second.get("/api/principle-sets").await;
    let imported = second.post(&format!("{route}/import"), json!({ "file": file.text, "overwriteIds": [] })).await;

    assert_eq!(preview.status, 200, "{}", preview.text);
    assert_eq!(preview.body["projectTitle"], json!("vega"));
    assert_eq!((&preview.body["newLanguages"], &preview.body["newFrameworks"], &preview.body["newTopics"]), (&json!(["Rust", "SQL"]), &json!(["Axum"]), &json!(["Persistence"])));
    assert_eq!(preview.body["sources"][0]["principles"][0]["state"], json!("NEW"));
    assert_eq!((&preview.body["principlesAfter"], &preview.body["changesChoice"]), (&json!(4), &json!(true)));
    assert_eq!(untouched.body.as_array().unwrap().len(), 1, "{}", untouched.text);
    assert_eq!(imported.status, 200, "{}", imported.text);
    assert_eq!((&imported.body["added"], &imported.body["rewritten"], &imported.body["kept"]), (&json!(5), &json!(0), &json!(0)));
    assert_eq!(imported.body["principles"], second.get(&route).await.body);

    let mut again = second.get(&format!("{route}/file")).await.body;
    again["project"] = file.body["project"].clone();
    assert_eq!(again, file.body);
    let (there, here) = (context(&first, "project:vega").await, context(&second, "project:orion").await);
    assert_eq!(principles_block(&here), principles_block(&there));
    assert_contains!(here, "Index every key, always.", "One layer each.");
    assert_lacks!(here, "Left out, always.");
}

#[tokio::test]
async fn an_import_refuses_a_wrong_file_and_an_unknown_project() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    let empty = json!({ "format": "rekall-principles", "version": 1, "project": { "label": "a", "title": "A" }, "topics": [], "sources": [], "own": [] });
    let newer = json!({ "format": "rekall-principles", "version": 2 });

    for route in ["import/preview", "import"] {
        let here = format!("/api/projects/{vega}/principles/{route}");
        let nowhere = format!("/api/projects/00000000-0000-0000-0000-000000000000/principles/{route}");
        let not_a_file = app.post(&here, json!({ "file": "{}" })).await;
        let too_new = app.post(&here, json!({ "file": newer.to_string() })).await;
        let missing = app.post(&here, json!({})).await;
        let too_large = app.post(&here, json!({ "file": "x".repeat(16 * 1024 * 1024) })).await;
        let unknown = app.post(&nowhere, json!({ "file": empty.to_string() })).await;

        assert_contains!(not_a_file.text, "This is not a principles file.");
        assert_contains!(too_new.text, "This file was written by a newer Rekall.");
        let statuses = (not_a_file.status, too_new.status, missing.status, too_large.status, unknown.status);
        assert_eq!(statuses, (400, 400, 400, 400, 404), "{route}: {}", too_large.text);
    }
}

#[tokio::test]
async fn general_comes_first_in_a_context_and_cannot_be_taken_away() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    let ada = json!({ "language": "Ada", "topic": "Errors", "title": "How to raise", "body": "By name." });
    app.call_tool("rekall_principle", ada).await;
    let any = json!({ "language": "general", "topic": "Methods", "title": "Handle the refusals first", "body": "Early." });
    let written = app.call_tool("rekall_principle", any).await;
    let own = json!({ "anchors": "project:vega", "topic": "Other", "title": "How to name a channel", "body": "By its source." });
    app.call_tool("rekall_principle", own).await;

    let library = app.get("/api/principle-sets").await;
    let general = library.body[0]["id"].clone();
    assert_contains!(written, "added to General, under Methods");
    assert_eq!((&library.body[0]["general"], &library.body[1]["general"]), (&json!(true), &json!(false)), "{}", library.text);
    app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": [library.body[1]["id"], general] })).await;

    let context = context(&app, "project:vega").await;
    let places: Vec<usize> = ["general=\"true\">\nEarly.", "language=\"Ada\">\nBy name.", "own=\"true\">\nBy its source."].iter().map(|element| context.find(element).unwrap()).collect();
    assert!(places.is_sorted(), "{places:?}");

    let route = format!("/api/principle-sets/{}", general.as_str().unwrap());
    let renamed = app.put(&route, json!({ "name": "Common" })).await;
    let deleted = app.delete(&route).await;
    let framework = app.post("/api/principle-sets", json!({ "name": "Web", "parentId": general })).await;
    let from_a_session = app.call_tool("rekall_principle", json!({ "language": "General", "framework": "Web", "topic": "Other", "title": "T", "body": "B" })).await;
    assert_eq!((renamed.status, deleted.status, framework.status), (409, 409, 400));
    assert_contains!(from_a_session, "General holds no frameworks");
}

#[tokio::test]
async fn a_session_that_writes_no_code_is_told_how_many_principles_there_are() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let vega = app.a_project(&acme, "vega", "ACTIVE").await;
    app.a_task(&vega, "ingest").await;
    let own = json!({ "anchors": "project:vega", "topic": "Other", "title": "How to name a channel", "body": "By its source." });
    app.call_tool("rekall_principle", own).await;

    let talk = app.call_tool("rekall_context", json!({ "anchors": "task:VE-1", "mode": "discuss" })).await;
    assert_contains!(talk, "<principles count=\"1\" loaded=\"false\">", "rekall_read_principles");
    assert_lacks!(talk, "By its source.");

    for arguments in [json!({ "anchors": "task:VE-1", "mode": "plan" }), json!({ "anchors": "task:VE-1", "mode": "work" }), json!({ "anchors": "task:VE-1" })] {
        assert_contains!(app.call_tool("rekall_context", arguments).await, "<principles count=\"1\">", "By its source.");
    }

    let read = app.call_tool("rekall_read_principles", json!({ "anchors": "project:vega", "whole": true })).await;
    assert_contains!(read, "# How to name a channel", "By its source.");
    assert_contains!(app.call_tool("rekall_read_principles", json!({ "whole": true })).await, "Pass `language` or `anchors` with `whole`.");
}

#[tokio::test]
async fn a_set_says_what_it_is_recognised_by_through_its_routes() {
    let app = app().await;
    let rust = app.post("/api/principle-sets", json!({ "name": "Rust" })).await;
    let axum = app.post("/api/principle-sets", json!({ "name": "Axum", "parentId": id(&rust) })).await;
    let route = format!("/api/principle-sets/{}", axum.body["id"].as_str().unwrap());

    let changed = app.put(&route, json!({ "filePatterns": ["**/routes/**"] })).await;
    let refused = app.put(&route, json!({ "filePatterns": ["src/["] })).await;

    assert_eq!((&rust.body["filePatterns"], &axum.body["packageNames"]), (&json!(["*.rs"]), &json!(["axum"])), "{}", axum.text);
    assert_eq!((&changed.body["filePatterns"], &changed.body["packageNames"]), (&json!(["**/routes/**"]), &json!(["axum"])), "{}", changed.text);
    assert_eq!(refused.status, 400, "{}", refused.text);
    assert_contains!(refused.text, "src/[");
}

async fn principle_pieces(app: &App, task_id: &str) -> Vec<Value> {
    let size = app.get(&format!("/api/tasks/{task_id}/context-size")).await.body;
    let part = size["parts"].as_array().unwrap().iter().find(|part| part["label"] == "Principles").unwrap();
    part["pieces"].as_array().unwrap().clone()
}

#[tokio::test]
async fn a_coding_session_reads_the_named_principles_and_loads_the_others() {
    let app = app().await;
    let acme = app.a_company("Acme").await;
    let repo = a_git_repo_with_one_commit("seed");
    let vega = app.a_project_in(&acme, "vega", repo.path()).await;
    let folder = repo.path().to_string_lossy();
    let committing = json!({ "label": "vega", "title": "Vega", "status": "ACTIVE", "companyId": acme, "repoFolder": folder, "autoCommit": true });
    app.put(&format!("/api/projects/{vega}"), committing).await;
    let task_id = app.a_task(&vega, "report-builder").await;
    for (language, framework, body) in [("Rust", "Axum", "Keep handlers thin."), ("TypeScript", "Vue", "Declare the props.")] {
        let principle = json!({ "language": language, "framework": framework, "topic": "Errors", "title": "A rule", "body": body });
        app.call_tool("rekall_principle", principle).await;
    }
    let sets = app.get("/api/principle-sets").await.body;
    let followed: Vec<&Value> = sets.as_array().unwrap().iter().filter(|set| set["general"] == false).map(|set| &set["id"]).collect();
    app.put(&format!("/api/projects/{vega}/principles/adoption"), json!({ "setIds": followed })).await;
    app.call_tool("rekall_propose_step", json!({ "anchors": "task:VE-1", "title": "Serve it", "principles": ["Rust/Axum"] })).await;
    let asked = json!({ "anchors": "task:VE-1", "mode": "work" });

    let before = app.call_tool("rekall_context", asked.clone()).await;
    assert_contains!(before, "Keep handlers thin.", "<not-loaded>", "- TypeScript/Vue: 1 principle");
    assert_lacks!(before, "Declare the props.");
    let step_named = json!({ "kind": "NAMED_BY_STEP", "number": 1, "title": "Serve it", "otherSteps": 0 });
    let pieces = principle_pieces(&app, &task_id).await;
    let measured: Vec<(&Value, &Value, &Value)> = pieces.iter().map(|piece| (&piece["name"], &piece["loads"], &piece["reason"])).collect();
    assert_eq!(measured[0], (&json!("Axum"), &json!(true), &step_named), "{pieces:?}");
    assert_eq!(measured[1], (&json!("Vue"), &json!(false), &json!({ "kind": "NOT_NAMED" })), "{pieces:?}");

    let running = app.call_tool("rekall_step", json!({ "anchors": "task:VE-1", "step": "1", "state": "running" })).await;
    assert_contains!(running, "This step names these languages and frameworks: Rust/Axum.");

    let loaded = app.call_tool("rekall_load_principles", json!({ "anchors": "task:VE-1", "principles": ["TypeScript/Vue"] })).await;
    assert_contains!(loaded, "Loaded for step 1 of `task:VE-1`.", "Declare the props.");

    let after = app.call_tool("rekall_context", asked).await;
    assert_contains!(after, "Keep handlers thin.", "Declare the props.");
    assert_lacks!(after, "<not-loaded>");

    let unnarrowed = context(&app, "task:VE-1").await;
    assert_contains!(unnarrowed, "<principles count=\"2\">");
}
