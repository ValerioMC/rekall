use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use async_trait::async_trait;
use rekall_core::claude::{InMemoryTerminalHost, SessionKind, SessionProvider, TerminalEnded, TerminalMode, TerminalOpening, TerminalQuota, TerminalTarget, TerminalView};
use rekall_core::queue::{ClaudeQueueOptions, QueueLaunch};
use rekall_core::{Ctx, EventBus};
use rekall_kernel::RekallError;
use rekall_store::{company, project, task, ProjectStatus, RunQueueState};
use sea_orm::{ActiveModelTrait, IntoActiveModel};
use tokio::sync::broadcast;

use super::*;

/// Counts what the console asks of the worker; starting goes through the queue as the real one does.
#[derive(Default)]
struct FakeRunner {
    nudges: AtomicUsize,
    stops: AtomicUsize,
    events: Arc<Mutex<Vec<&'static str>>>,
}

#[async_trait]
impl QueueRunner for FakeRunner {
    fn nudge(&self) {
        self.events.lock().unwrap().push("nudge");
        self.nudges.fetch_add(1, Ordering::SeqCst);
    }

    async fn start(&self, queue: &RunQueueService, start_at: Option<Instant>) -> Result<RunQueueView> {
        queue.start(start_at).await
    }

    async fn stop(&self) -> Result<RunQueueView> {
        self.stops.fetch_add(1, Ordering::SeqCst);
        Err(RekallError::conflict("The fake has nothing to stop."))
    }
}

/// Wraps `InMemoryTerminalHost` to record close attempts and optionally fail shutdown.
struct TrackingHost {
    inner: InMemoryTerminalHost,
    events: Arc<Mutex<Vec<&'static str>>>,
    close_attempts: AtomicUsize,
    fail_close: Mutex<Option<String>>,
}

impl TrackingHost {
    fn new(events: Arc<Mutex<Vec<&'static str>>>) -> Self {
        Self { inner: InMemoryTerminalHost::new(), events, close_attempts: AtomicUsize::new(0), fail_close: Mutex::new(None) }
    }

    fn add_session(&self, task_id: Id, mode: TerminalMode, works_steps: bool, kind: SessionKind) -> TerminalView {
        let view = TerminalView {
            mode,
            works_steps,
            ..InMemoryTerminalHost::session_on(TerminalTarget::Task(task_id), kind)
        };
        self.inner.add(view.clone());
        view
    }

    fn fail_next_close(&self, message: &str) {
        *self.fail_close.lock().unwrap() = Some(message.to_string());
    }
}

#[async_trait]
impl TerminalHost for TrackingHost {
    async fn open(&self, opening: TerminalOpening) -> Result<TerminalView> {
        self.inner.open(opening).await
    }

    fn list(&self) -> Vec<TerminalView> {
        self.inner.list()
    }

    fn get(&self, id: Id) -> Option<TerminalView> {
        self.inner.get(id)
    }

    async fn close(&self, id: Id, reason: &str) -> Option<TerminalView> {
        self.inner.close(id, reason).await
    }

    async fn close_for_handoff(&self, id: Id, reason: &str) -> Result<Option<TerminalView>> {
        self.inner.close_for_handoff(id, reason).await
    }

    async fn close_planning_session(&self, task_id: Id, expected_session_id: Id, reason: &str) -> Result<Option<TerminalView>> {
        self.close_attempts.fetch_add(1, Ordering::SeqCst);
        self.events.lock().unwrap().push("close");
        if let Some(message) = self.fail_close.lock().unwrap().take() {
            return Err(RekallError::conflict(message));
        }
        self.inner.close_planning_session(task_id, expected_session_id, reason).await
    }

    fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded> {
        self.inner.subscribe_ended()
    }

    fn subscribe_quota(&self) -> Option<broadcast::Receiver<TerminalQuota>> {
        self.inner.subscribe_quota()
    }

    fn has_live_for(&self, task_id: Id) -> bool {
        self.inner.has_live_for(task_id)
    }

    fn work_session_for(&self, task_id: Id) -> Option<TerminalView> {
        self.inner.work_session_for(task_id)
    }

    async fn renew(&self, id: Id, provider: Option<SessionProvider>) -> Result<TerminalView> {
        self.inner.renew(id, provider).await
    }
}

struct World {
    service: RunQueueControlService,
    runner: Arc<FakeRunner>,
    host: Arc<TrackingHost>,
    events: Arc<Mutex<Vec<&'static str>>>,
    task_id: Id,
}

async fn world() -> World {
    let database = rekall_store::open_in_memory().await.unwrap();
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&database.conn).await.unwrap();
    let project = project::Model {
        id: Id::random(),
        label: "vega".into(),
        title: "Vega".into(),
        status: ProjectStatus::Active,
        icon: "folder".into(),
        description: None,
        blueprint_markdown: None,
        repo_folder: None,
        auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: String::new(),
        company_id: company.id,
        created_at: now,
        updated_at: now,
    };
    project.clone().into_active_model().insert(&database.conn).await.unwrap();
    let task = task::Model::new("report".into(), "Report".into(), project.id, now);
    task.clone().into_active_model().insert(&database.conn).await.unwrap();
    let events = Arc::new(Mutex::new(Vec::new()));
    let runner = Arc::new(FakeRunner { events: events.clone(), ..Default::default() });
    let host = Arc::new(TrackingHost::new(events.clone()));
    World {
        service: RunQueueControlService::new(RunQueueService::new(ctx), runner.clone(), host.clone()),
        runner,
        host,
        events,
        task_id: task.id,
    }
}

fn queue_command(task_id: Id, planning_session_id: Option<Id>) -> QueueTaskCommand {
    QueueTaskCommand { task_id, launch: Default::default(), planning_session_id }
}

#[tokio::test]
async fn adding_a_task_wakes_the_worker() {
    let world = world().await;

    let queued = world.service.add(queue_command(world.task_id, None)).await.unwrap();

    assert_eq!(queued.items.len(), 1);
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 1);
    assert_eq!(world.host.close_attempts.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn a_refused_add_leaves_the_worker_asleep() {
    let world = world().await;

    assert!(world.service.add(queue_command(Id::random(), None)).await.is_err());

    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn stopping_is_the_workers_to_do() {
    let world = world().await;

    assert!(world.service.stop().await.is_err());

    assert_eq!(world.runner.stops.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn running_in_the_queue_starts_an_idle_queue_and_wakes_the_worker() {
    let world = world().await;

    let started = world.service.run_in_queue(queue_command(world.task_id, None)).await.unwrap();

    assert_eq!(started.state, RunQueueState::Running);
    assert_eq!(started.items.len(), 1);
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn updating_settings_wakes_the_worker() {
    let world = world().await;

    let updated = world.service.update_settings(RunQueueSettingsCommand { parallel_sessions: Some(3), ..Default::default() }).await.unwrap();

    assert_eq!(updated.parallel_sessions, 3);
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn a_refused_settings_update_leaves_the_worker_asleep() {
    let world = world().await;

    assert!(world.service.update_settings(RunQueueSettingsCommand { parallel_sessions: Some(99), ..Default::default() }).await.is_err());

    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn adding_with_a_confirmed_planning_session_closes_it_before_nudging() {
    let world = world().await;
    let plan = world.host.add_session(world.task_id, TerminalMode::Plan, false, SessionKind::Chat);

    let added = world.service.add(queue_command(world.task_id, Some(plan.id))).await.unwrap();

    assert_eq!(added.state, RunQueueState::Idle);
    assert_eq!(added.items.len(), 1);
    assert!(!world.host.has_live_for(world.task_id));
    assert_eq!(*world.events.lock().unwrap(), vec!["close", "nudge"]);
}

#[tokio::test]
async fn running_in_queue_with_a_confirmed_planning_session_closes_it_before_arming_and_nudging() {
    let world = world().await;
    let plan = world.host.add_session(world.task_id, TerminalMode::Plan, false, SessionKind::Terminal);

    let armed = world.service.run_in_queue(queue_command(world.task_id, Some(plan.id))).await.unwrap();

    assert_eq!(armed.state, RunQueueState::Running);
    assert_eq!(armed.items.len(), 1);
    assert!(!world.host.has_live_for(world.task_id));
    assert_eq!(*world.events.lock().unwrap(), vec!["close", "nudge"]);
}

#[tokio::test]
async fn a_missing_live_session_still_permits_normal_queueing() {
    let world = world().await;

    let added = world.service.add(queue_command(world.task_id, Some(Id::random()))).await.unwrap();

    assert_eq!(added.items.len(), 1);
    assert_eq!(*world.events.lock().unwrap(), vec!["close", "nudge"]);
}

#[tokio::test]
async fn invalid_launch_and_duplicate_refuse_without_closing_the_planning_session() {
    let world = world().await;
    let plan = world.host.add_session(world.task_id, TerminalMode::Plan, false, SessionKind::Chat);

    let bad_launch = QueueTaskCommand {
        task_id: world.task_id,
        launch: QueueLaunch {
            provider: SessionProvider::Claude,
            claude_options: Some(ClaudeQueueOptions { model: Some("--help".into()), effort: None }),
            ..Default::default()
        },
        planning_session_id: Some(plan.id),
    };
    assert!(matches!(world.service.run_in_queue(bad_launch).await.unwrap_err(), RekallError::IllegalArgument(_)));
    assert!(world.host.has_live_for(world.task_id));
    assert_eq!(world.host.close_attempts.load(Ordering::SeqCst), 0);
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 0);

    world.service.add(queue_command(world.task_id, None)).await.unwrap();
    let duplicate = world.service.run_in_queue(queue_command(world.task_id, Some(plan.id))).await.unwrap_err();
    assert!(matches!(duplicate, RekallError::Conflict(_)));
    assert!(world.host.has_live_for(world.task_id));
    assert_eq!(world.host.close_attempts.load(Ordering::SeqCst), 0);
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn stale_planning_session_id_conflicts_without_touching_the_queue() {
    let world = world().await;
    let live = world.host.add_session(world.task_id, TerminalMode::Plan, false, SessionKind::Chat);

    let refused = world.service.run_in_queue(queue_command(world.task_id, Some(Id::random()))).await.unwrap_err();

    assert!(matches!(refused, RekallError::Conflict(_)));
    assert!(world.host.get(live.id).is_some());
    assert!(world.service.view().await.unwrap().items.is_empty());
    assert_eq!(world.service.view().await.unwrap().state, RunQueueState::Idle);
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn a_planning_session_promoted_to_work_conflicts_without_closing_or_queueing() {
    let world = world().await;
    let promoted = world.host.add_session(world.task_id, TerminalMode::Plan, true, SessionKind::Chat);

    let refused = world.service.add(queue_command(world.task_id, Some(promoted.id))).await.unwrap_err();

    assert!(matches!(refused, RekallError::Conflict(_)));
    assert!(world.host.get(promoted.id).is_some());
    assert!(world.service.view().await.unwrap().items.is_empty());
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 0);
}

#[tokio::test]
async fn unrelated_session_modes_conflict_without_closing_or_queueing() {
    for (mode, works_steps) in [(TerminalMode::Work, true), (TerminalMode::Refine, false)] {
        let world = world().await;
        let session = world.host.add_session(world.task_id, mode, works_steps, SessionKind::Terminal);

        let refused = world.service.run_in_queue(queue_command(world.task_id, Some(session.id))).await.unwrap_err();

        assert!(matches!(refused, RekallError::Conflict(_)));
        assert!(world.host.get(session.id).is_some());
        assert!(world.service.view().await.unwrap().items.is_empty());
        assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 0);
    }
}

#[tokio::test]
async fn failed_shutdown_conflicts_and_leaves_the_queue_untouched() {
    let world = world().await;
    let plan = world.host.add_session(world.task_id, TerminalMode::Plan, false, SessionKind::Terminal);
    world.host.fail_next_close("Could not verify that the outgoing terminal stopped.");

    let refused = world.service.run_in_queue(queue_command(world.task_id, Some(plan.id))).await.unwrap_err();

    assert!(matches!(refused, RekallError::Conflict(_)));
    assert!(world.host.get(plan.id).is_some());
    assert!(world.service.view().await.unwrap().items.is_empty());
    assert_eq!(world.service.view().await.unwrap().state, RunQueueState::Idle);
    assert_eq!(world.runner.nudges.load(Ordering::SeqCst), 0);
}
