use rekall_kernel::{Id, Instant};
use rekall_store::{
    commit_reference, company, document, project, project_component, project_section, section_context, task_deviation, task_step, wrapup,
    DocumentContextMode, KnowledgeAction, ProjectStatus, TaskStepState, WrapupAuthor,
};
use sea_orm::{ActiveModelTrait, DatabaseConnection, IntoActiveModel};

use super::*;
use crate::knowledge::{KnowledgeProposal, KnowledgeProposalService, PageEdit, ProposedChange, ProposedEdit};
use crate::EventBus;

struct World {
    sources: KnowledgeSourceService,
    proposals: KnowledgeProposalService,
    _database: rekall_store::Database,
}

/// Project `vega`: page *Setup*, component `api`, and `VG-12` with a done step, an open one and a draft.
async fn world() -> World {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false,
        knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: "VG".into(), company_id: company.id, created_at: now, updated_at: now,
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    let mut monitor = rekall_store::task::Model::new("monitor".into(), "Monitor payments".into(), vega.id, now);
    monitor.code = "VG-12".into();
    monitor.description = Some("Watch the payment service.".into());
    monitor.clone().into_active_model().insert(db).await.unwrap();
    let cluster = a_step(db, monitor.id, 0, "Configure the cluster", TaskStepState::Done, "The cluster is `payments-prod`.").await;
    let dashboard = a_step(db, monitor.id, 1, "Draw the dashboard", TaskStepState::Open, "Plot latency.").await;
    a_step(db, monitor.id, 2, "Page the on-call", TaskStepState::Draft, "Maybe later.").await;

    let general = section_context::Model { id: Id::random(), project_id: vega.id, title: "General".into(), position: 0, created_at: now, updated_at: now };
    general.clone().into_active_model().insert(db).await.unwrap();
    let setup = project_section::Model {
        id: Id::random(), project_id: vega.id, context_id: general.id, title: "Setup".into(), body_markdown: "Install staging.".into(),
        position: 0, created_at: now, updated_at: now,
    };
    setup.into_active_model().insert(db).await.unwrap();
    let api = project_component::Model {
        id: Id::random(), project_id: vega.id, name: "api".into(), folder: "/work/vega/api".into(), summary: String::new(),
        description: "About the api.".into(), position: 0, created_at: now, updated_at: now,
    };
    api.into_active_model().insert(db).await.unwrap();

    let note = document::Model {
        id: Id::random(), task_id: monitor.id, title: "alerts.md".into(), kind: "notes".into(), body_markdown: "Alert at 2s.".into(), source_path: None,
        context_mode: DocumentContextMode::Reference, position: 0, created_at: now, updated_at: now,
    };
    note.into_active_model().insert(db).await.unwrap();
    let wrapup = wrapup::Model {
        id: Id::random(), task_id: monitor.id, body_markdown: "Metrics are scraped.".into(), written_by: WrapupAuthor::Claude,
        created_at: now, updated_at: now,
    };
    wrapup.into_active_model().insert(db).await.unwrap();
    task_deviation::Model::new(monitor.id, 1, "A second namespace.".into(), now).into_active_model().insert(db).await.unwrap();
    for (hash, subject, step_id) in [("aaaaaaa", "feat: scrape", Some(cluster.id)), ("bbbbbbb", "feat: plot", Some(dashboard.id))] {
        let commit = commit_reference::Model {
            id: Id::random(), task_id: monitor.id, step_id, component_id: None, commit_hash: hash.into(), comment: subject.into(),
            diff: None, in_context: false, created_at: Instant::now(),
        };
        commit.into_active_model().insert(db).await.unwrap();
    }

    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    World { sources: KnowledgeSourceService::new(ctx.clone()), proposals: KnowledgeProposalService::new(ctx), _database: database }
}

async fn a_step(db: &DatabaseConnection, task_id: Id, position: i32, title: &str, state: TaskStepState, detail: &str) -> task_step::Model {
    let now = Instant::now();
    let step = task_step::Model {
        id: Id::random(), task_id, title: title.into(), guide_markdown: None, body_markdown: Some(detail.into()), state, running_at: None, claimed_at: None,
        done_at: None, position, passes_json: "[]".into(), flow_x: None, flow_y: None, max_visits: None, starts_session: false, session_provider: None,
        connection_id: None, created_at: now, updated_at: now,
    };
    step.clone().into_active_model().insert(db).await.unwrap();
    step
}

#[tokio::test]
async fn a_task_read_carries_every_checklist_step_with_its_detail_finished_ones_too() {
    let world = world().await;

    let read = world.sources.read_task(None, "VG-12", None).await.unwrap();

    let steps: Vec<(i32, &str, Option<&str>)> =
        read.task.steps.iter().map(|step| (step.number, step.title.as_str(), step.body_markdown.as_deref())).collect();
    assert_eq!(
        steps,
        [
            (1, "Configure the cluster", Some("The cluster is `payments-prod`.")),
            (2, "Draw the dashboard", Some("Plot latency.")),
        ]
    );
    assert_eq!((read.task.description.as_deref(), read.task.wrapup.as_deref()), (Some("Watch the payment service."), Some("Metrics are scraped.")));
    assert_eq!(read.task.notes[0].body_markdown, "Alert at 2s.");
    assert_eq!(read.task.deviations[0].step_title.as_deref(), Some("Configure the cluster"));
    let commits: Vec<(&str, Option<i32>)> = read.task.commits.iter().map(|commit| (commit.subject.as_str(), commit.step_number)).collect();
    assert_eq!(commits, [("feat: scrape", Some(1)), ("feat: plot", Some(2))]);
}

#[tokio::test]
async fn naming_a_step_narrows_the_steps_deviations_and_commits_to_it_and_keeps_the_task_text() {
    let world = world().await;

    let read = world.sources.read_task(None, "VG-12", Some("Draw the dashboard")).await.unwrap();

    assert_eq!(read.task.step_number, Some(2));
    assert_eq!(read.task.steps.iter().map(|step| step.number).collect::<Vec<_>>(), [2]);
    assert!(read.task.deviations.is_empty());
    assert_eq!(read.task.commits.iter().map(|commit| commit.subject.as_str()).collect::<Vec<_>>(), ["feat: plot"]);
    assert_eq!((read.task.wrapup.as_deref(), read.task.notes.len()), (Some("Metrics are scraped."), 1));
}

#[tokio::test]
async fn a_draft_or_an_unknown_step_is_refused() {
    let world = world().await;

    let draft = world.sources.read_task(None, "VG-12", Some("3")).await.unwrap_err();
    let unknown = world.sources.read_task(None, "VG-12", Some("9")).await.unwrap_err();

    assert!(draft.message().contains("is a draft"), "{}", draft.message());
    assert!(unknown.message().contains("There is no step 9"), "{}", unknown.message());
}

#[tokio::test]
async fn the_base_says_what_the_project_already_holds_and_what_is_waiting() {
    let world = world().await;
    let monitoring = ProposedEdit::Page(PageEdit {
        action: KnowledgeAction::Add, title: Some("Monitoring".into()), new_title: None, area: None, body: Some("Grafana.".into()),
    });
    let proposal = KnowledgeProposal {
        changes: vec![ProposedChange { edit: monitoring, reason: Some("New.".into()), sources: vec![] }],
        ..Default::default()
    };
    world.proposals.propose(None, Some("VG-12"), proposal).await.unwrap();

    let base = world.sources.read_task(None, "VG-12", None).await.unwrap().base;

    assert_eq!(base.project_anchor, "project:vega");
    assert_eq!(base.areas.iter().map(|area| area.title.as_str()).collect::<Vec<_>>(), ["General"]);
    assert_eq!(base.pages.iter().map(|page| page.title.as_str()).collect::<Vec<_>>(), ["Setup"]);
    assert_eq!(base.components, ["api"]);
    assert_eq!(base.waiting.iter().map(|change| change.title.as_str()).collect::<Vec<_>>(), ["Monitoring"]);
}

#[tokio::test]
async fn a_project_read_lists_the_due_tasks_with_the_length_of_their_sources_and_covering_one_lowers_the_count() {
    let world = world().await;
    let vega = ProjectRef::bare("vega");

    let before = world.sources.read_project(&vega).await.unwrap();
    let covering = KnowledgeProposal { covered: vec!["VG-12".into()], ..Default::default() };
    world.proposals.propose(Some(&vega), None, covering).await.unwrap();
    let after = world.sources.read_project(&vega).await.unwrap();

    assert_eq!((before.coverage.executed, before.coverage.covered, before.coverage.due), (1, 0, 1));
    let due = &before.next_due[0];
    assert_eq!((due.code.as_str(), due.title.as_str()), ("VG-12", "Monitor payments"));
    assert_eq!(due.characters, world.sources.read_task(None, "VG-12", None).await.unwrap().task.characters());
    assert_eq!((after.coverage.covered, after.coverage.due, after.next_due.len()), (1, 0, 0));
    assert_eq!(after.base.pages.len(), 1);
}
