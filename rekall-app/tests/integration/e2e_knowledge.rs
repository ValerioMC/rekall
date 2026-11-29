//! The changes proposed to a project's knowledge base: a session records them through
//! `rekall_propose_knowledge` and nothing in the knowledge base changes.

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
