use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use rekall_core::knowledge::KnowledgePageDiscussionService;
use rekall_core::review::TaskReviewService;
use rekall_core::claude::{SessionKind, SessionProvider, TerminalEnded, TerminalHost, TerminalOpening, TerminalView};
use rekall_core::worktree::{ScriptedWorktreeHost, TaskWorktreeService, WorktreeLayout};
use rekall_core::{Ctx, EventBus, Services};
use rekall_kernel::Instant;
use rekall_store::{company, project, ProjectStatus, TaskStepState};
use sea_orm::{ActiveModelTrait, IntoActiveModel};
use tokio::sync::broadcast;

use super::*;

/// Opens every terminal unless told not to, and remembers each opening it was asked for.
struct FakeHost {
    refuse_with: Option<&'static str>,
    openings: Mutex<Vec<TerminalOpening>>,
}

#[async_trait]
impl TerminalHost for FakeHost {
    async fn open(&self, opening: TerminalOpening) -> Result<TerminalView> {
        if let Some(reason) = self.refuse_with {
            return Err(RekallError::illegal(reason));
        }
        let view = view_on(&opening.target);
        self.openings.lock().unwrap().push(opening);
        Ok(view)
    }

    fn list(&self) -> Vec<TerminalView> {
        Vec::new()
    }

    fn get(&self, _id: Id) -> Option<TerminalView> {
        None
    }

    async fn close(&self, _id: Id, _reason: &str) -> Option<TerminalView> {
        None
    }

    fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded> {
        broadcast::channel(1).0.subscribe()
    }

    fn has_live_for(&self, _task_id: Id) -> bool {
        false
    }

    fn work_session_for(&self, _task_id: Id) -> Option<TerminalView> {
        None
    }

    async fn renew(&self, id: Id, _provider: Option<SessionProvider>) -> Result<TerminalView> {
        Err(RekallError::conflict(format!("The fake host does not renew {id}.")))
    }
}

fn view_on(target: &TerminalTarget) -> TerminalView {
    let task_id = match target {
        TerminalTarget::Task(task_id) => Some(*task_id),
        TerminalTarget::Project(_) => None,
    };
    let now = Instant::now();
    TerminalView {
        id: Id::random(),
        project_id: Id::random(),
        task_id,
        anchors: "project:app".into(),
        working_dir: "/work/app".into(),
        project_label: "app".into(),
        task_code: None,
        task_title: None,
        mode: TerminalMode::Work,
        works_steps: false,
        discussion: None,
        principle: None,
        provider: Default::default(),
        skip_permissions: false,
        model: None,
        effort: None,
        kind: SessionKind::Terminal,
        live: true,
        awaiting_permission: false,
        chat_state: None,
        started_at: now,
        last_activity_at: now,
        connections: Vec::new(),
    }
}

struct World {
    service: QuickTaskService,
    tasks: TaskService,
    review: TaskReviewService,
    host: Arc<FakeHost>,
    project_id: Id,
}

async fn world(refuse_with: Option<&'static str>) -> World {
    let database = rekall_store::open_in_memory().await.unwrap();
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&database.conn).await.unwrap();
    let project = project::Model {
        id: Id::random(),
        label: "app".into(),
        title: "App".into(),
        status: ProjectStatus::Active,
        icon: "folder".into(),
        description: None,
        blueprint_markdown: None,
        repo_folder: None,
        auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: "QT".into(),
        company_id: company.id,
        created_at: now,
        updated_at: now,
    };
    project.clone().into_active_model().insert(&database.conn).await.unwrap();
    let services = Services::new(ctx.clone(), Arc::new(rekall_core::check::ScriptedCheckRunner::new()));
    let tasks = TaskService::new(ctx.clone(), services.review.clone(), services.time_entries.clone());
    let host = Arc::new(FakeHost { refuse_with, openings: Mutex::new(Vec::new()) });
    let service = QuickTaskService::new(ctx.clone(), tasks.clone(), TerminalService::new(host.clone(), TaskWorktreeService::new(ctx.clone(), Arc::new(ScriptedWorktreeHost::new()), WorktreeLayout::new(std::env::temp_dir().join("rekall-quick-worktrees"))), KnowledgePageDiscussionService::new(ctx.clone())));
    World { service, tasks, review: services.review.clone(), host, project_id: project.id }
}

fn command(project_id: Id, text: &str) -> QuickTaskCommand {
    QuickTaskCommand { project_id, text: text.into(), provider: Default::default(), skip_permissions: true, model: Some("sonnet".into()), effort: None, kind: SessionKind::Chat }
}

#[tokio::test]
async fn the_text_becomes_a_quick_task_titled_by_its_first_line_with_a_session_opened_on_it() {
    let world = world(None).await;
    let started = world.service.create(command(world.project_id, "Fix the typo in README\nIt says recieve.")).await.unwrap();
    assert!(started.task.quick);
    assert!(!started.task.auto_accepted);
    assert_eq!(started.task.title, "Fix the typo in README");
    assert_eq!(started.task.code, "QT-1");
    assert_eq!(started.task.description.as_deref(), Some("Fix the typo in README\nIt says recieve."));
    assert_eq!(started.task.review_state, TaskStepState::Open);
    let openings = world.host.openings.lock().unwrap();
    assert_eq!(openings.len(), 1);
    assert_eq!(openings[0].target, TerminalTarget::Task(started.task.id));
    assert!(openings[0].skip_permissions);
    assert_eq!(openings[0].model.as_deref(), Some("sonnet"));
    assert_eq!(openings[0].kind, SessionKind::Chat);
}

#[tokio::test]
async fn a_blank_text_is_refused_and_nothing_is_created() {
    let world = world(None).await;
    let refusal = world.service.create(command(world.project_id, "  \n ")).await.unwrap_err();
    assert!(matches!(refusal, RekallError::IllegalArgument(_)), "{refusal}");
    assert!(world.tasks.list(Some(world.project_id)).await.unwrap().is_empty());
}

#[tokio::test]
async fn quick_tasks_can_run_side_by_side_on_one_project() {
    let world = world(None).await;
    let first = world.service.create(command(world.project_id, "First change")).await.unwrap();
    world.review.session_running(first.task.id, true).await.unwrap();
    let second = world.service.create(command(world.project_id, "Second change")).await.unwrap();
    world.review.session_running(second.task.id, true).await.unwrap();
    let third = world.service.create(command(world.project_id, "Third change")).await.unwrap();
    assert!(third.task.quick);
    assert_eq!(world.tasks.list(Some(world.project_id)).await.unwrap().len(), 3);
}

#[tokio::test]
async fn the_same_request_twice_gets_the_next_code_once_the_first_is_out_of_the_way() {
    let world = world(None).await;
    let first = world.service.create(command(world.project_id, "Fix the typo")).await.unwrap();
    world.tasks.review(first.task.id, TaskStepState::Done).await.unwrap();
    let second = world.service.create(command(world.project_id, "Fix the typo")).await.unwrap();
    assert_eq!(second.task.code, "QT-2");
}

#[tokio::test]
async fn a_session_that_cannot_open_takes_the_task_away_with_it() {
    let world = world(Some("Set this project's folder on its page before opening a terminal here.")).await;
    let refusal = world.service.create(command(world.project_id, "Fix the typo")).await.unwrap_err();
    assert!(refusal.to_string().contains("Set this project's folder"), "{refusal}");
    assert!(world.tasks.list(Some(world.project_id)).await.unwrap().is_empty());
}
