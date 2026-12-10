//! The changes proposed to a project's knowledge base: a session records them through
//! `rekall_propose_knowledge` and nothing in the knowledge base changes until the console accepts
//! them; what an accepted change replaces is kept as a version the console restores.

mod support;

use serde_json::{json, Value};
use support::{app, id};

struct Vega {
    project_id: String,
    setup_id: String,
}

/// Project `vega` with the page *Setup* and the task `VE-1`.
async fn vega(app: &support::App) -> Vega {
    let company_id = app.a_company("Acme").await;
    let project_id = app.a_project(&company_id, "vega", "ACTIVE").await;
    app.a_task(&project_id, "monitor").await;
    let setup_id = id(&app.post(&format!("/api/projects/{project_id}/sections"), json!({ "title": "Setup", "bodyMarkdown": "Install staging." })).await);
    Vega { project_id, setup_id }
}

fn monitoring_proposal() -> Value {
    json!({
        "anchors": "task:VE-1",
        "changes": [
            { "subject": "page", "action": "add", "title": "Monitoring", "area": "Operations", "body": "Watched in Grafana.", "reason": "VE-1 set up monitoring." },
            { "subject": "entry", "action": "add", "page": "Monitoring", "name": "Payments dashboard", "address": "https://grafana.vega.example/d/payments", "environment": "production", "reason": "Where it is seen." },
            { "subject": "page", "action": "rewrite", "title": "Setup", "body": "Run it locally.", "reason": "Staging is already deployed." }
        ],
        "covered": ["VE-1"]
    })
}

async fn pages(app: &support::App, vega: &Vega) -> Vec<(String, String)> {
    app.get(&format!("/api/projects/{}/sections", vega.project_id))
        .await
        .list()
        .iter()
        .map(|page| (page["title"].as_str().unwrap().to_string(), page["bodyMarkdown"].as_str().unwrap().to_string()))
        .collect()
}

#[tokio::test]
async fn a_session_proposes_changes_that_wait_and_no_page_or_entry_changes() {
    let app = app().await;
    let vega = vega(&app).await;
    let mut stream = app.open_stream().await;

    let answer = app.call_tool("rekall_propose_knowledge", monitoring_proposal()).await;

    assert_contains!(
        answer,
        "Nothing in the knowledge base of `project:vega` changed",
        "Recorded now: 3 changes, 0 in place of a waiting one.",
        "- add page \"Monitoring\", from VE-1 (this call)",
        "- add entry \"Payments dashboard (production)\", from VE-1 (this call)",
        "- rewrite page \"Setup\", from VE-1 (this call)",
        "Marked read: VE-1."
    );
    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Install staging.".to_string())]);
    assert!(app.get(&format!("/api/projects/{}/coordinates", vega.project_id)).await.list().is_empty());
    assert_eq!(app.count("SELECT COUNT(*) FROM knowledge_change WHERE state = 'PENDING'", vec![]).await, 3);
    assert_eq!(app.count("SELECT COUNT(*) FROM knowledge_coverage", vec![]).await, 1);
    assert_contains!(stream.await_line("event:knowledge", 5).await, "knowledge");

    let again = app
        .call_tool(
            "rekall_propose_knowledge",
            json!({ "anchors": "project:vega", "changes": [{ "subject": "page", "action": "remove", "title": "Setup", "reason": "Obsolete." }] }),
        )
        .await;
    assert_contains!(again, "A change is already waiting on the page 'Setup': rewrite, from VE-1.", "pass `replace`");

    assert_eq!(app.delete(&format!("/api/project-sections/{}", vega.setup_id)).await.status, 204);
    app.delete(&format!("/api/projects/{}", vega.project_id)).await;
    assert_eq!(app.count("SELECT COUNT(*) FROM knowledge_change", vec![]).await, 0);
    assert_eq!(app.count("SELECT COUNT(*) FROM knowledge_coverage", vec![]).await, 0);
}

async fn waiting(app: &support::App, vega: &Vega) -> Vec<Value> {
    app.get(&format!("/api/projects/{}/knowledge/changes", vega.project_id)).await.get("pending").as_array().unwrap().clone()
}

fn change_id(changes: &[Value], title: &str) -> String {
    changes.iter().find(|change| change["title"] == title).unwrap()["id"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn accepted_changes_reach_the_knowledge_base_and_rejected_ones_leave_it_as_it_was() {
    let app = app().await;
    let vega = vega(&app).await;
    app.call_tool("rekall_propose_knowledge", monitoring_proposal()).await;
    let changes = waiting(&app, &vega).await;
    assert_eq!((changes.len(), changes[0]["stale"].as_bool(), changes[1]["blocker"]["kind"].as_str()), (3, Some(false), Some("PAGE_WAITING")));
    let counts = app.get("/api/knowledge/pending-counts").await.list();
    assert_eq!((counts[0]["projectId"].as_str(), counts[0]["count"].as_i64()), (Some(vega.project_id.as_str()), Some(3)));
    let dashboard = change_id(&changes, "Payments dashboard (production)");
    let alone = app.post_empty(&format!("/api/knowledge-changes/{dashboard}/accept")).await;
    assert_eq!(alone.status, 409, "{}", alone.text);
    assert_contains!(alone.text, "Accept the new page 'Monitoring' first");

    let monitoring = app.post_empty(&format!("/api/knowledge-changes/{}/accept", change_id(&changes, "Monitoring"))).await;
    let entry = app.post_empty(&format!("/api/knowledge-changes/{dashboard}/accept")).await;
    let setup = app.post_empty(&format!("/api/knowledge-changes/{}/reject", change_id(&changes, "Setup"))).await;

    assert_eq!((monitoring.status, entry.status, setup.status), (200, 200, 200), "{} {} {}", monitoring.text, entry.text, setup.text);
    assert_eq!(setup.str("state"), "REJECTED");
    assert_eq!(app.post_empty(&format!("/api/knowledge-changes/{dashboard}/accept")).await.status, 409);
    assert_eq!(
        pages(&app, &vega).await,
        [("Setup".to_string(), "Install staging.".to_string()), ("Monitoring".to_string(), "Watched in Grafana.".to_string())]
    );
    let read = app.call_tool("rekall_read_sections", json!({ "anchors": "project:vega", "title": "Monitoring" })).await;
    assert_contains!(read, "Watched in Grafana.", "- Payments dashboard (production): https://grafana.vega.example/d/payments", "from `task:VE-1`");
    let listed = app.get(&format!("/api/projects/{}/knowledge/changes", vega.project_id)).await;
    assert_eq!(listed.get("settled").as_array().unwrap().len(), 3);
}

#[tokio::test]
async fn a_hand_edit_makes_a_change_out_of_date_and_a_restore_brings_back_what_an_accept_replaced() {
    let app = app().await;
    let vega = vega(&app).await;
    let rewrite = |body: &str| {
        json!({ "anchors": "task:VE-1", "replace": true, "changes": [{ "subject": "page", "action": "rewrite", "title": "Setup", "body": body, "reason": "Staging is deployed." }] })
    };
    app.call_tool("rekall_propose_knowledge", rewrite("Run it locally.")).await;
    let change = change_id(&waiting(&app, &vega).await, "Setup");
    app.put(&format!("/api/project-sections/{}", vega.setup_id), json!({ "bodyMarkdown": "Edited by hand." })).await;

    let refused = app.post_empty(&format!("/api/knowledge-changes/{change}/accept")).await;
    let batch = app.post_empty(&format!("/api/projects/{}/knowledge/changes/accept-all", vega.project_id)).await;

    assert_eq!((refused.status, batch.status), (409, 409), "{} {}", refused.text, batch.text);
    assert_contains!(batch.text, "Setup (out of date)");
    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Edited by hand.".to_string())]);
    assert_eq!(app.post_empty(&format!("/api/projects/{}/knowledge/changes/reject-all", vega.project_id)).await.status, 200);
    assert!(waiting(&app, &vega).await.is_empty());

    app.call_tool("rekall_propose_knowledge", rewrite("Run it locally.")).await;
    let accepted = app.post_empty(&format!("/api/projects/{}/knowledge/changes/accept-all", vega.project_id)).await;
    assert_eq!(accepted.status, 200, "{}", accepted.text);
    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Run it locally.".to_string())]);
    let versions = app.get(&format!("/api/knowledge/records/{}/versions", vega.setup_id)).await.list();
    assert_eq!((versions.len(), versions[0]["snapshot"]["body"].as_str()), (1, Some("Edited by hand.")));

    let restored = app.post_empty(&format!("/api/knowledge-versions/{}/restore", versions[0]["id"].as_str().unwrap())).await;

    assert_eq!(restored.status, 200, "{}", restored.text);
    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Edited by hand.".to_string())]);
    app.delete(&format!("/api/project-sections/{}", vega.setup_id)).await;
    assert_eq!(app.count("SELECT COUNT(*) FROM knowledge_version", vec![]).await, 0);
}

#[tokio::test]
async fn a_finished_task_is_read_whole_and_the_project_switch_stops_the_context_asking_for_proposals() {
    let app = app().await;
    let vega = vega(&app).await;
    let task_id = app.a_task(&vega.project_id, "alerts").await;
    let step_id = app.a_step(&task_id, "Page the on-call", Some("The rota is in `ops/rota.md`.")).await;
    app.patch(&format!("/api/steps/{step_id}"), json!({ "done": true })).await;
    let project = app.get(&format!("/api/projects/{}", vega.project_id)).await;
    assert_eq!(project.get("knowledgeProposals"), &json!(true));

    let read = app.call_tool("rekall_read_knowledge", json!({ "anchors": "task:VE-2" })).await;
    let narrowed = app.call_tool("rekall_read_knowledge", json!({ "anchors": "task:VE-2", "step": "1" })).await;
    let asked = app.call_tool("rekall_context", json!({ "anchors": "task:VE-2" })).await;

    assert_contains!(read, "# Sources of `task:VE-2`", "The rota is in `ops/rota.md`.", "# Knowledge base of `project:vega`", "- Setup (16 characters)");
    assert_contains!(narrowed, "Narrowed to step 1");
    assert_contains!(asked, "`knowledge`: propose.");

    let mut body = project.body.clone();
    body["knowledgeProposals"] = json!(false);
    let saved = app.put(&format!("/api/projects/{}", vega.project_id), body.clone()).await;
    assert_eq!(saved.status, 200, "{}", saved.text);
    body.as_object_mut().unwrap().remove("knowledgeProposals");
    let kept = app.put(&format!("/api/projects/{}", vega.project_id), body).await;

    assert_eq!(kept.get("knowledgeProposals"), &json!(false), "{}", kept.text);
    assert_lacks!(app.call_tool("rekall_context", json!({ "anchors": "task:VE-2" })).await, "`knowledge`");
}

#[tokio::test]
async fn a_scan_offers_the_executed_tasks_and_only_the_rest_once_some_are_covered() {
    let app = app().await;
    let vega = vega(&app).await;
    let alerts = app.a_task(&vega.project_id, "alerts").await;
    for task in [&alerts, &app.a_task(&vega.project_id, "budget").await] {
        let step = app.a_step(task, "Do it", None).await;
        app.patch(&format!("/api/steps/{step}"), json!({ "done": true })).await;
    }
    let coverage = format!("/api/projects/{}/knowledge/coverage", vega.project_id);
    assert_eq!(app.get(&coverage).await.body, json!({ "executed": 2, "covered": 0, "due": 2 }));

    let first = app.call_tool("rekall_read_knowledge", json!({ "anchors": "project:vega" })).await;
    app.call_tool("rekall_propose_knowledge", json!({ "anchors": "project:vega", "covered": ["VE-2"] })).await;
    let second = app.call_tool("rekall_read_knowledge", json!({ "anchors": "project:vega" })).await;

    assert_contains!(first, "0 of 2 executed tasks read, 2 due", "`task:VE-2`", "`task:VE-3`");
    assert_contains!(second, "1 of 2 executed tasks read, 1 due", "`task:VE-3`");
    assert_lacks!(second, "`task:VE-2`");
    assert_eq!(app.get(&coverage).await.body, json!({ "executed": 2, "covered": 1, "due": 1 }));
    let stepped = app.call_tool("rekall_read_knowledge", json!({ "anchors": "project:vega", "step": "1" })).await;
    assert_contains!(stepped, "'step' needs a task anchor");
}

#[tokio::test]
async fn a_project_that_reviews_writes_keeps_a_sessions_page_and_component_until_they_are_accepted() {
    let app = app().await;
    let vega = vega(&app).await;
    let project = app.get(&format!("/api/projects/{}", vega.project_id)).await;
    assert_eq!(project.get("reviewSessionWrites"), &json!(false));
    let saved = app
        .put(
            &format!("/api/projects/{}", vega.project_id),
            json!({ "label": "vega", "title": "vega", "status": "ACTIVE", "companyId": project.str("companyId"), "reviewSessionWrites": true }),
        )
        .await;
    assert_eq!(saved.get("reviewSessionWrites"), &json!(true), "{}", saved.text);

    let page = app.call_tool("rekall_project_section", json!({ "anchors": "task:VE-1", "title": "Setup", "body": "Run it locally.", "replace": true })).await;
    let component = app
        .call_tool(
            "rekall_component",
            json!({ "anchors": "project:vega task:VE-1", "name": "relay", "folder": "/work/relay", "summary": "Forwards alerts.", "description": "About it." }),
        )
        .await;

    assert_contains!(page, "reviews what sessions write, so nothing was changed", "a rewrite of the page \"Setup\"");
    assert_contains!(component, "a new component \"relay\"");
    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Install staging.".to_string())]);
    assert!(app.get(&format!("/api/projects/{}/components", vega.project_id)).await.list().is_empty());

    let changes = waiting(&app, &vega).await;
    assert_eq!(changes.len(), 2);
    for change in &changes {
        assert_eq!(change["sourceTaskCodes"], json!(["VE-1"]));
        let accepted = app.post_empty(&format!("/api/knowledge-changes/{}/accept", change["id"].as_str().unwrap())).await;
        assert_eq!(accepted.status, 200, "{}", accepted.text);
    }

    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Run it locally.".to_string())]);
    let components = app.get(&format!("/api/projects/{}/components", vega.project_id)).await.list();
    assert_eq!((components.len(), components[0]["name"].as_str()), (1, Some("relay")));
    let versions = app.get(&format!("/api/knowledge/records/{}/versions", vega.setup_id)).await.list();
    assert_eq!(versions.len(), 1);
}

const RELEASE_BODY: &str = "1. Run `./release deploy prod-eu`.\n2. Confirm that the last healthy release is available for rollback.";
const REVISED_RELEASE_BODY: &str = "1. Confirm that the last healthy release is available for rollback.\n2. Run `./release deploy prod-eu`.";

async fn discussion_read(app: &support::App, target: &Value) -> Value {
    let answer = app.call_tool("rekall_read_page_discussion", json!({ "anchors": "project:vega", "target": target })).await;
    serde_json::from_str(&answer).unwrap_or_else(|_| panic!("the read is not JSON: {answer}"))
}

async fn discussion_submit(app: &support::App, target: &Value, revision: &Value, markdown: &str) -> String {
    app.call_tool(
        "rekall_propose_page_discussion",
        json!({ "anchors": "project:vega", "target": target, "revision": revision, "markdown": markdown, "reason": "The rollback check belongs before the deploy command." }),
    )
    .await
}

#[tokio::test]
async fn knowledge_page_discussion_revises_a_waiting_proposal_in_place_and_the_normal_accept_publishes_it() {
    let app = app().await;
    let vega = vega(&app).await;
    app.call_tool(
        "rekall_propose_knowledge",
        json!({ "anchors": "project:vega", "changes": [
            { "subject": "page", "action": "add", "title": "Deploying to prod-eu", "area": "Operations", "body": RELEASE_BODY, "reason": "Record the prod-eu release." }
        ] }),
    )
    .await;
    let proposal = change_id(&waiting(&app, &vega).await, "Deploying to prod-eu");
    let target = json!({ "kind": "change", "id": proposal });

    let read = discussion_read(&app, &target).await;
    assert_eq!((read["title"].as_str(), read["markdown"].as_str()), (Some("Deploying to prod-eu"), Some(RELEASE_BODY)));
    let submitted = discussion_submit(&app, &target, &read["revision"], REVISED_RELEASE_BODY).await;

    let answer: Value = serde_json::from_str(&submitted).unwrap_or_else(|_| panic!("the submission is not JSON: {submitted}"));
    assert_eq!(answer["changeId"], proposal.as_str());
    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Install staging.".to_string())]);
    let still_waiting = waiting(&app, &vega).await;
    assert_eq!(still_waiting.len(), 1);
    assert_eq!(still_waiting[0]["id"], proposal.as_str());
    assert_eq!(still_waiting[0]["after"]["body"], REVISED_RELEASE_BODY);
    assert_eq!(still_waiting[0]["reason"], "The rollback check belongs before the deploy command.");

    let accepted = app.post_empty(&format!("/api/knowledge-changes/{proposal}/accept")).await;

    assert_eq!(accepted.status, 200, "{}", accepted.text);
    assert_eq!(
        pages(&app, &vega).await,
        [("Setup".to_string(), "Install staging.".to_string()), ("Deploying to prod-eu".to_string(), REVISED_RELEASE_BODY.to_string())]
    );
}

#[tokio::test]
async fn knowledge_page_discussion_gives_a_saved_page_one_waiting_rewrite_and_refuses_a_draft_the_source_moved_from() {
    let app = app().await;
    let vega = vega(&app).await;
    let target = json!({ "kind": "page", "id": vega.setup_id });
    let read = discussion_read(&app, &target).await;
    let edited = app.put(&format!("/api/project-sections/{}", vega.setup_id), json!({ "title": "Setup", "bodyMarkdown": "Install staging, then prod." })).await;
    assert_eq!(edited.status, 200, "{}", edited.text);

    let refused = discussion_submit(&app, &target, &read["revision"], "Run it locally.").await;

    assert_contains!(refused, "Reload the source and agree on the revision again.");
    assert!(waiting(&app, &vega).await.is_empty());
    let fresh = discussion_read(&app, &target).await;
    assert_eq!(fresh["markdown"], "Install staging, then prod.");
    let submitted = discussion_submit(&app, &target, &fresh["revision"], "Install staging, then prod, with a rollback check.").await;
    assert_contains!(submitted, "changeId");
    assert_eq!(pages(&app, &vega).await, [("Setup".to_string(), "Install staging, then prod.".to_string())]);
    let rewrite = waiting(&app, &vega).await;
    assert_eq!((rewrite.len(), rewrite[0]["action"].as_str()), (1, Some("REWRITE")));
    assert_eq!(rewrite[0]["after"]["body"], "Install staging, then prod, with a rollback check.");
    let second = app.call_tool("rekall_read_page_discussion", json!({ "anchors": "project:vega", "target": target })).await;
    assert_contains!(second, "A proposal already waits for this page.");
}

#[tokio::test]
async fn knowledge_page_discussion_reaches_the_launch_only_through_a_page_or_proposal_of_the_project() {
    let app = app().await;
    let vega = vega(&app).await;
    let unknown = json!({ "kind": "page", "id": "00000000-0000-0000-0000-000000000001" });

    let launch = app
        .post(&format!("/api/projects/{}/terminals", vega.project_id), json!({ "mode": "DISCUSS_PAGE", "discussion": unknown }))
        .await;
    let without_target = app.post(&format!("/api/projects/{}/terminals", vega.project_id), json!({ "mode": "DISCUSS_PAGE" })).await;

    assert_eq!(launch.status, 404, "{}", launch.text);
    assert_eq!(without_target.status, 400, "{}", without_target.text);
}
