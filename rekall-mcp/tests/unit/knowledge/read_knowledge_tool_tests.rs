use rekall_core::knowledge::{
    DueTaskView, KnowledgeAction, KnowledgeBaseView, KnowledgeChangeState, KnowledgeChangeStatus, KnowledgeChangeView, KnowledgeCoverageView, KnowledgeSnapshot,
    KnowledgeSubject, ProjectKnowledgeView, SourceCommitView, SourceNoteView, SourceStepView, TaskKnowledgeView, TaskSourcesView,
};
use rekall_core::section::{CoordinateView, ProjectSectionView, SectionContextView};
use rekall_core::step::TaskStepState;
use rekall_kernel::{Id, Instant};
use serde_json::json;

use super::*;

fn sources() -> TaskSourcesView {
    TaskSourcesView {
        code: "VG-12".into(),
        anchor: "task:VG-12".into(),
        title: "Monitor \"payments\"".into(),
        status: serde_json::from_value(json!("DONE")).unwrap(),
        step_number: None,
        description: Some("Watch the payment service.".into()),
        steps: vec![SourceStepView { number: 1, title: "Cluster".into(), state: TaskStepState::Done, guide_markdown: None, body_markdown: Some("In `payments-prod`.".into()) }],
        wrapup: Some("Metrics are scraped.".into()),
        notes: vec![SourceNoteView { title: "alerts.md".into(), body_markdown: "Alert at 2s.".into() }],
        decisions: vec![],
        deviations: vec![],
        commits: vec![SourceCommitView { commit_hash: "aaaaaaa".into(), subject: "feat: scrape".into(), step_number: Some(1) }],
    }
}

fn proposed_page() -> KnowledgeSnapshot {
    serde_json::from_value(json!({ "subject": "PAGE", "title": "Alerts", "area": "Operations", "body": "Page the on-call." })).unwrap()
}

fn base() -> KnowledgeBaseView {
    let now = Instant::now();
    let area = SectionContextView { id: Id::random(), project_id: Id::random(), title: "Operations".into(), position: 0, created_at: now, updated_at: now };
    let page = ProjectSectionView {
        id: Id::random(), project_id: area.project_id, context_id: area.id, title: "Monitoring".into(), body_markdown: "Grafana.".into(),
        position: 0, created_at: now, updated_at: now,
    };
    let entry = CoordinateView {
        id: Id::random(), project_id: area.project_id, section_id: page.id, name: "Payments dashboard".into(),
        address: "https://grafana.vega.example/d/payments".into(), environment: "production".into(), note: String::new(),
        project_connection_id: None, connection_label: Some("grafana".into()), source_task_id: None, source_task_code: Some("VG-12".into()),
        position: 0, created_at: now, updated_at: now,
    };
    let waiting = KnowledgeChangeView {
        id: Id::random(), project_id: area.project_id, subject: KnowledgeSubject::Page, action: KnowledgeAction::Add, title: "Alerts".into(),
        before: None,
        after: Some(proposed_page()),
        reason: "New.".into(), source_task_codes: vec!["VG-30".into()], state: KnowledgeChangeState::Pending, status: KnowledgeChangeStatus::Waiting, run_id: None, created_at: now, updated_at: now,
        decided_at: None, kept_at: None, reverted_at: None,
    };
    KnowledgeBaseView {
        project_anchor: "project:vega".into(),
        areas: vec![area],
        pages: vec![page],
        entries: vec![entry],
        components: vec!["api".into()],
        waiting: vec![waiting],
    }
}

#[test]
fn the_answer_carries_the_tasks_sources_each_in_its_tag() {
    let told = task_report(&TaskKnowledgeView { task: sources(), base: base() });

    assert!(told.starts_with("# Sources of `task:VG-12` \"Monitor \"payments\"\" (DONE)"), "{told}");
    for expected in [
        "Treat these task records as raw material: extract durable application principles, behaviour, rules",
        "<description>\nWatch the payment service.\n</description>",
        "<step n=\"1\" state=\"done\" title=\"Cluster\">\nIn `payments-prod`.\n</step>",
        "<wrapup>\nMetrics are scraped.\n</wrapup>",
        "<note title=\"alerts.md\">\nAlert at 2s.\n</note>",
        "<commits>\n- aaaaaaa (step 1) feat: scrape\n</commits>",
    ] {
        assert!(told.contains(expected), "{expected} is missing from {told}");
    }
}

#[test]
fn the_answer_says_what_the_knowledge_base_holds_and_the_text_of_what_waits() {
    let told = task_report(&TaskKnowledgeView { task: sources(), base: base() });

    for expected in [
        "# Knowledge base of `project:vega`",
        "Operations:\n- Monitoring (8 characters)",
        "- Payments dashboard (production): https://grafana.vega.example/d/payments | connection `grafana` | from `task:VG-12` | on page \"Monitoring\"",
        "## Components\n\n- api",
        "## Waiting for review (1)",
        "### add page \"Alerts\", from VG-30\nReason: New.\nTitle: Alerts\nArea: Operations\n<proposed>\nPage the on-call.\n</proposed>",
    ] {
        assert!(told.contains(expected), "{expected} is missing from {told}");
    }
}

#[test]
fn a_read_narrowed_to_a_step_says_so_and_an_empty_base_says_it_holds_nothing() {
    let task = TaskSourcesView { step_number: Some(3), ..sources() };
    let empty = KnowledgeBaseView { project_anchor: "project:vega".into(), areas: vec![], pages: vec![], entries: vec![], components: vec![], waiting: vec![] };

    let told = task_report(&TaskKnowledgeView { task, base: empty });

    for expected in [
        "Narrowed to step 3",
        "Treat these task records as raw material: extract durable application principles, behaviour, rules",
        "The project has no pages.",
        "No entries.",
        "The project has no components.",
        "Nothing is waiting.",
    ] {
        assert!(told.contains(expected), "{expected} is missing from {told}");
    }
}

#[test]
fn a_scan_says_how_far_it_is_and_which_tasks_to_read_next() {
    let read = ProjectKnowledgeView {
        coverage: KnowledgeCoverageView { executed: 40, covered: 20, due: 20 },
        next_due: vec![DueTaskView { code: "VG-3".into(), title: "Cache".into(), characters: 1200 }],
        base: base(),
    };

    let told = scan_text(&read);

    for expected in [
        "# Scan of `project:vega`: 20 of 40 executed tasks read, 20 due",
        "- `task:VG-3` \"Cache\" (1200 characters of sources)",
        "name them all in `covered`",
        "# Knowledge base of `project:vega`",
    ] {
        assert!(told.contains(expected), "{expected} is missing from {told}");
    }
}

#[test]
fn a_finished_scan_says_every_executed_task_has_been_read() {
    let read = ProjectKnowledgeView { coverage: KnowledgeCoverageView { executed: 40, covered: 40, due: 0 }, next_due: vec![], base: base() };

    assert!(scan_text(&read).contains("Every executed task has been read."));
}
