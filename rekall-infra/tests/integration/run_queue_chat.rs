//! The run queue on chat sessions, against a host of that kind that keeps no process: the queue
//! opens the kind its settings name, carries a task across the sessions its steps ask for, fails an
//! item whose session ends unclaimed and moves on, and says on the item when its session waits for
//! a person to answer a permission prompt.

mod support;
#[path = "support/queue_quota.rs"]
mod queue_quota;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use rekall_core::claude::{ClaudeUsageView, CodexSessionOptions, InMemoryTerminalHost, Limit, SessionKind, SessionProvider, Severity, TerminalEnded, TerminalHost, TerminalOpening, TerminalView, UsageReader};
use rekall_core::chat::ChatPipe;
use rekall_core::queue::{ClaudeQueueOptions, QueueLaunch, QueueRunner, RunQueueService, RunQueueSettings};
use rekall_core::EventBus;
use rekall_infra::chat::ChatSessionManager;
use rekall_infra::session::{SessionLauncher, WorkMarker};
use rekall_infra::cli::{ClaudeCli, EnvironmentSource};
use rekall_infra::pty::PtyTerminals;
use rekall_infra::queue::{RunQueueRunner, RunQueueUsage};
use rekall_infra::session::SessionHosts;
use rekall_infra::ClaudeConfig;
use rekall_kernel::{Id, Instant, RekallError, Result};
use rekall_store::{task, task_step, RunQueueItemState, RunQueueState, TaskStepState};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};
use tokio::sync::{broadcast, Notify};
use support::{eventually, world, World};
use queue_quota::{chosen_launch, exercise_live_handoffs, quota_runner, QuotaUsage};

const FAKE_CLAUDE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/fake_claude.sh");
const CLAUDE_REPLY: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixtures/chat/plain_reply.jsonl");
const FAKE_CODEX: &str = include_str!("../fixtures/fake_codex_chat.sh");
const FAKE_ANTIGRAVITY: &str = include_str!("../fixtures/fake_antigravity_chat.sh");

#[tokio::test]
async fn every_chat_provider_can_handoff_to_each_other_provider_on_fresh_hard_usage() {
    exercise_live_handoffs(SessionKind::Chat, |world| {
        quota_chat_hosts(world).0
    }).await;
}

fn quota_chat_hosts(world: &World) -> (Arc<SessionHosts>, Arc<ChatSessionManager>) {
    world.install_codex(FAKE_CODEX);
    world.install_antigravity(FAKE_ANTIGRAVITY);
    let environment = Arc::new(ChatFixtureEnvironment { received: world.home.path().join("received.jsonl") });
    let cli = ClaudeCli::new(Some(FAKE_CLAUDE), world.home.path().to_path_buf(), environment);
    let launcher = SessionLauncher::new(cli, world.broker("http://127.0.0.1:0"), world.telemetry());
    let config = ClaudeConfig { home: world.home.path().to_path_buf(), ..ClaudeConfig::default() };
    let chat = ChatSessionManager::new(world.services.terminal_launch.clone(), launcher, world.work_marker(), &config, world.events.clone());
    let host = Arc::new(SessionHosts::start(Arc::new(PtyTerminals::new(world.terminals(8))), chat.clone(), 8));
    (host, chat)
}

#[tokio::test]
async fn codex_quota_beats_a_late_exit_but_retryable_and_ordinary_errors_keep_the_same_chat() {
    for hard_error in ["hard quota", "hard quota and exit"] {
        let world = world().await;
        let project = world.project("alpha", Some(world.folder.path())).await;
        let task = world.task(&project, "stepless").await;
        let (host, chat) = quota_chat_hosts(&world);
        let usage = QuotaUsage::new();
        usage.set(SessionProvider::Claude, 20.0);
        usage.set(SessionProvider::Codex, 20.0);
        let (queue, runner) = quota_runner(&world, host.clone(), &usage, SessionKind::Chat, None).await;
        queue.add(task.id, chosen_launch(SessionProvider::Codex)).await.unwrap();
        runner.start(&queue, None).await.unwrap();
        eventually("the Codex Chat", || async { host.has_live_for(task.id) }).await;
        let outgoing = host.list()[0].id;
        for error in ["retryable quota", "ordinary quota text"] {
            chat.send(outgoing, error).unwrap();
            eventually("the fixture read the prompt", || async {
                std::fs::read_to_string(world.home.path().join("received.jsonl")).is_ok_and(|log| log.contains(error))
            }).await;
            assert!(host.get(outgoing).is_some());
        }
        std::fs::write(world.folder.path().join("draft.txt"), "interrupted draft").unwrap();
        chat.send(outgoing, hard_error).unwrap();
        eventually("Claude resumed the task", || async {
            host.work_session_for(task.id).is_some_and(|session| session.provider == SessionProvider::Claude)
        }).await;
        eventually("the queue records the stepless handoff", || async {
            queue.view().await.unwrap().items[0].detail.as_deref().is_some_and(|detail| detail.contains("Resuming the unfinished task"))
        }).await;
        assert!(host.get(outgoing).is_none());
        assert_eq!(host.list().len(), 1);
        assert_eq!(queue.view().await.unwrap().items[0].state, RunQueueItemState::Running);
        assert_eq!(task::Entity::find_by_id(task.id).one(world.db()).await.unwrap().unwrap().review_state, TaskStepState::Running);
        assert_eq!(std::fs::read_to_string(world.folder.path().join("draft.txt")).unwrap(), "interrupted draft");
        runner.stop().await.unwrap();
    }
}

#[tokio::test]
async fn enabling_switching_during_a_live_chat_approval_defers_the_usage_handoff() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "approval").await;
    let step = world.step(&task, "Only", 0, TaskStepState::Open).await;
    let (host, chat) = quota_chat_hosts(&world);
    let usage = QuotaUsage::new();
    usage.set(SessionProvider::Claude, 20.0);
    usage.set(SessionProvider::Codex, 20.0);
    let (queue, runner) = quota_runner(&world, host.clone(), &usage, SessionKind::Chat, None).await;
    queue.update_settings(RunQueueSettings { auto_switch_provider: Some(false), session_kind: SessionKind::Chat, ..Default::default() }).await.unwrap();
    let launch = QueueLaunch {
        provider: SessionProvider::Codex,
        codex_options: Some(CodexSessionOptions::new(false, Some("gpt-test"), Some("high")).unwrap()),
        ..QueueLaunch::default()
    };
    queue.add(task.id, launch).await.unwrap();
    runner.start(&queue, None).await.unwrap();
    eventually("the Codex Chat", || async { host.has_live_for(task.id) }).await;
    let outgoing = host.list()[0].id;
    world.services.steps.transition(Some("alpha"), "approval", Some("1"), TaskStepState::Running).await.unwrap();
    chat.send(outgoing, "request approval").unwrap();
    eventually("the permission wait is visible", || async {
        host.get(outgoing).is_some_and(|session| session.awaiting_permission)
            && queue.view().await.unwrap().items[0].detail.as_deref().is_some_and(|detail| detail.contains("permission prompt"))
    }).await;
    queue.update_settings(RunQueueSettings { auto_switch_provider: Some(true), session_kind: SessionKind::Chat, ..Default::default() }).await.unwrap();
    usage.advance(16);
    usage.set(SessionProvider::Codex, 100.0);
    runner.nudge();
    tokio::time::sleep(Duration::from_millis(100)).await;
    assert!(host.get(outgoing).unwrap().awaiting_permission);
    assert_eq!(world.step_state(&task, &step).await, TaskStepState::Running);

    chat.interrupt(outgoing).unwrap();
    eventually("Codex ended the permission turn", || async {
        host.get(outgoing).is_some_and(|session| !session.awaiting_permission)
    }).await;
    usage.advance(16);
    usage.set(SessionProvider::Codex, 100.0);
    runner.nudge();
    eventually("Claude resumed after the permission turn", || async {
        host.work_session_for(task.id).is_some_and(|session| session.provider == SessionProvider::Claude)
    }).await;
    assert!(!host.list()[0].awaiting_permission);
    assert!(!host.list()[0].skip_permissions);
    assert_eq!(world.step_state(&task, &step).await, TaskStepState::Open);
    runner.stop().await.unwrap();
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ShutdownRace {
    Claim,
    Stop,
    Failed,
}

struct GatedShutdown {
    host: InMemoryTerminalHost,
    marker: WorkMarker,
    entered: Notify,
    proceed: Notify,
    race: ShutdownRace,
}

#[async_trait::async_trait]
impl TerminalHost for GatedShutdown {
    async fn open(&self, opening: TerminalOpening) -> Result<TerminalView> {
        self.host.open(opening).await
    }

    fn list(&self) -> Vec<TerminalView> { self.host.list() }
    fn get(&self, id: Id) -> Option<TerminalView> { self.host.get(id) }
    fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded> { self.host.subscribe_ended() }
    fn has_live_for(&self, task_id: Id) -> bool { self.host.has_live_for(task_id) }
    fn work_session_for(&self, task_id: Id) -> Option<TerminalView> { self.host.work_session_for(task_id) }

    async fn renew(&self, id: Id, provider: Option<SessionProvider>) -> Result<TerminalView> {
        self.host.renew(id, provider).await
    }

    async fn close(&self, id: Id, reason: &str) -> Option<TerminalView> {
        self.host.close(id, reason).await
    }

    async fn close_for_handoff(&self, id: Id, reason: &str) -> Result<Option<TerminalView>> {
        self.entered.notify_one();
        self.proceed.notified().await;
        if self.race == ShutdownRace::Failed {
            return Err(RekallError::conflict("Could not verify that the outgoing chat process stopped."));
        }
        let closed = self.host.close(id, reason).await;
        if let Some(session) = &closed {
            self.marker.release_interrupted_work(session.task_id).await?;
        }
        Ok(closed)
    }

    async fn open_for_handoff(&self, opening: TerminalOpening, working_dir: &str) -> Result<TerminalView> {
        self.host.open_for_handoff(opening, working_dir).await
    }
}

#[tokio::test]
async fn claim_stop_and_failed_shutdown_each_prevent_a_second_opening() {
    for race in [ShutdownRace::Claim, ShutdownRace::Stop, ShutdownRace::Failed] {
        let world = world().await;
        world.install_codex(FAKE_CODEX);
        let project = world.project("alpha", Some(world.folder.path())).await;
        let task = world.task(&project, "race").await;
        let step = world.step(&task, "Only", 0, TaskStepState::Open).await;
        let host = Arc::new(GatedShutdown {
            host: InMemoryTerminalHost::new(),
            marker: world.work_marker(),
            entered: Notify::new(),
            proceed: Notify::new(),
            race,
        });
        let usage = QuotaUsage::new();
        usage.set(SessionProvider::Claude, 20.0);
        usage.set(SessionProvider::Codex, 20.0);
        let (queue, runner) = quota_runner(&world, host.clone(), &usage, SessionKind::Chat, None).await;
        queue.add(task.id, chosen_launch(SessionProvider::Codex)).await.unwrap();
        runner.start(&queue, None).await.unwrap();
        eventually("the outgoing session", || async { host.has_live_for(task.id) }).await;
        world.services.steps.transition(Some("alpha"), "race", Some("1"), TaskStepState::Running).await.unwrap();
        usage.advance(16);
        usage.set(SessionProvider::Codex, 100.0);
        runner.nudge();
        tokio::time::timeout(Duration::from_secs(3), host.entered.notified()).await.unwrap();
        match race {
            ShutdownRace::Claim => {
                claim(&world, "race", "1").await;
                host.proceed.notify_one();
                eventually("the claim wins", || async { queue.view().await.unwrap().items[0].state == RunQueueItemState::Finished }).await;
                assert_eq!(world.step_state(&task, &step).await, TaskStepState::Claimed);
            }
            ShutdownRace::Stop => {
                let mut stop = std::pin::pin!(runner.stop());
                assert!(tokio::time::timeout(Duration::from_millis(40), &mut stop).await.is_err());
                host.proceed.notify_one();
                stop.await.unwrap();
                assert_eq!(queue.view().await.unwrap().items[0].state, RunQueueItemState::Queued);
            }
            ShutdownRace::Failed => {
                host.proceed.notify_one();
                eventually("the unverified shutdown is reported", || async {
                    queue.view().await.unwrap().items[0].state == RunQueueItemState::Failed
                }).await;
                assert!(host.has_live_for(task.id));
                let item = &queue.view().await.unwrap().items[0];
                assert!(item.detail.as_deref().unwrap().contains("Could not verify"));
                assert_eq!(world.step_state(&task, &step).await, TaskStepState::Running);
            }
        }
        assert_eq!(host.host.openings().len(), 1);
        runner.shutdown();
    }
}

/// Reads 10 % of the session limit, and counts how often it was asked.
#[derive(Default)]
struct CountedUsage(AtomicUsize);

#[async_trait::async_trait]
impl UsageReader for CountedUsage {
    async fn current(&self) -> ClaudeUsageView {
        self.0.fetch_add(1, Ordering::SeqCst);
        ClaudeUsageView::ok(
            vec![Limit {
                key: "session".into(),
                label: "Current session".into(),
                percent: 10.0,
                severity: Severity::Normal,
                resets_at: Some(Instant::now().plus(chrono::TimeDelta::hours(2))),
            }],
            Instant::now(),
        )
    }

    async fn refresh(&self) -> ClaudeUsageView {
        self.current().await
    }
}

struct Harness {
    queue: RunQueueService,
    runner: RunQueueRunner,
    host: Arc<InMemoryTerminalHost>,
    usage: Arc<CountedUsage>,
}

async fn harness(world: &World) -> Harness {
    let queue = RunQueueService::new(world.services.ctx.clone());
    let host = Arc::new(InMemoryTerminalHost::new());
    let usage = Arc::new(CountedUsage::default());
    let runner = RunQueueRunner::start(
        queue.clone(),
        host.clone(),
        RunQueueUsage { claude_cli: world.claude_cli(), claude: usage.clone(), codex: world.codex(), antigravity: world.antigravity() },
        world.services.task_work.clone(),
        world.services.steps.clone(),
        world.worktrees().0,
        &world.events,
        rekall_core::system_clock(),
        Duration::from_millis(100),
        Duration::from_millis(50),
    );
    queue.update_settings(RunQueueSettings { ceiling_percent: Some(80), skip_permissions: true, session_kind: SessionKind::Chat, ..RunQueueSettings::default() }).await.unwrap();
    Harness { queue, runner, host, usage }
}

async fn item_states(queue: &RunQueueService) -> Vec<(RunQueueItemState, Option<String>)> {
    queue.view().await.unwrap().items.into_iter().map(|item| (item.state, item.detail)).collect()
}

async fn step_opening_a_session(world: &World, task: &task::Model, title: &str, position: i32) -> task_step::Model {
    let mut step = task_step::Model::new(task.id, title.into(), position, Instant::now());
    step.state = TaskStepState::Open;
    step.starts_session = true;
    step.clone().into_active_model().insert(world.db()).await.unwrap();
    step
}

async fn claim(world: &World, task: &str, number: &str) {
    world.services.steps.transition(Some("alpha"), task, Some(number), TaskStepState::Claimed).await.unwrap();
}

#[tokio::test]
async fn the_kind_the_settings_name_is_kept_and_read_back() {
    let world = world().await;
    let harness = harness(&world).await;

    assert_eq!(harness.queue.view().await.unwrap().session_kind, SessionKind::Chat);
    assert_eq!(harness.queue.snapshot().await.unwrap().session_kind, SessionKind::Chat);

    let reset = harness.queue.update_settings(RunQueueSettings::default()).await.unwrap();
    assert_eq!(reset.session_kind, SessionKind::Terminal);
}

#[tokio::test]
async fn a_task_with_a_step_that_opens_a_session_runs_in_two_chat_sessions() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "busy").await;
    world.step(&task, "First", 0, TaskStepState::Open).await;
    world.step(&task, "Second", 1, TaskStepState::Open).await;
    step_opening_a_session(&world, &task, "Third", 2).await;
    let harness = harness(&world).await;

    harness.queue.add(task.id, QueueLaunch::default()).await.unwrap();
    harness.runner.start(&harness.queue, None).await.unwrap();
    eventually("the first chat session", || async { harness.host.openings().len() == 1 }).await;
    let first = harness.host.list().pop().unwrap();
    assert_eq!(harness.host.openings()[0].kind, SessionKind::Chat);

    claim(&world, "busy", "1").await;
    eventually("the session to stay while its group has a step left", || async { harness.host.renewed().is_empty() }).await;
    let reads_before_the_boundary = harness.usage.0.load(Ordering::SeqCst);
    claim(&world, "busy", "2").await;

    eventually("the second chat session", || async { harness.host.renewed() == vec![first.id] }).await;
    let second = harness.host.list().pop().unwrap();
    assert_ne!(second.id, first.id);
    assert_eq!(second.kind, SessionKind::Chat);
    assert_eq!(harness.host.list().len(), 1, "the first session was closed for the second");
    assert_eq!(harness.host.openings().len(), 1, "the second session is a renewal, not another opening");
    assert!(harness.usage.0.load(Ordering::SeqCst) > reads_before_the_boundary, "the ceiling was read at the boundary");

    claim(&world, "busy", "3").await;
    eventually("the queue to finish", || async { harness.queue.view().await.unwrap().state == RunQueueState::Idle }).await;
    assert_eq!(item_states(&harness.queue).await[0].0, RunQueueItemState::Finished);
    assert!(harness.host.list().is_empty());
}

#[tokio::test]
async fn a_chat_session_that_ends_before_its_work_is_claimed_fails_the_item_and_the_queue_moves_on() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let first = world.task(&project, "first").await;
    world.step(&first, "Only", 0, TaskStepState::Open).await;
    let second = world.task(&project, "second").await;
    world.step(&second, "Only", 0, TaskStepState::Open).await;
    let harness = harness(&world).await;

    harness.queue.add(first.id, QueueLaunch::default()).await.unwrap();
    harness.queue.add(second.id, QueueLaunch::default()).await.unwrap();
    harness.runner.start(&harness.queue, None).await.unwrap();
    eventually("the first session", || async { harness.host.has_live_for(first.id) }).await;
    harness.host.end(harness.host.list()[0].id);

    eventually("the first item to fail and the second to run", || async {
        let states = item_states(&harness.queue).await;
        states[0].0 == RunQueueItemState::Failed && states[1].0 == RunQueueItemState::Running
    })
    .await;
    assert_eq!(item_states(&harness.queue).await[0].1.as_deref(), Some("The session ended before its work was claimed."));
    assert!(harness.host.has_live_for(second.id));
    assert_eq!(harness.host.openings().iter().map(|opening| opening.kind).collect::<Vec<_>>(), vec![SessionKind::Chat, SessionKind::Chat]);
}

#[tokio::test]
async fn a_chat_session_waiting_on_a_permission_prompt_is_a_running_item_that_says_so() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "busy").await;
    world.step(&task, "Only", 0, TaskStepState::Open).await;
    let harness = harness(&world).await;

    harness.queue.add(task.id, QueueLaunch::default()).await.unwrap();
    harness.runner.start(&harness.queue, None).await.unwrap();
    eventually("the session", || async { harness.host.has_live_for(task.id) }).await;
    let session = harness.host.list()[0].id;

    harness.host.awaiting_permission(session, true);
    eventually("the item to say it waits", || async {
        item_states(&harness.queue).await[0].1.as_deref() == Some("Waiting for you to answer a permission prompt in the chat session.")
    })
    .await;
    assert_eq!(item_states(&harness.queue).await[0].0, RunQueueItemState::Running);
    assert!(harness.host.has_live_for(task.id));

    harness.host.awaiting_permission(session, false);
    eventually("the item to stop saying it waits", || async { item_states(&harness.queue).await[0].1.is_none() }).await;
    assert_eq!(item_states(&harness.queue).await[0].0, RunQueueItemState::Running);
}

struct ChatFixtureEnvironment {
    received: PathBuf,
}

#[async_trait::async_trait]
impl EnvironmentSource for ChatFixtureEnvironment {
    async fn current(&self) -> HashMap<String, String> {
        HashMap::from([
            ("PATH".into(), "/usr/bin:/bin".into()),
            ("FAKE_CLAUDE_FIXTURE".into(), CLAUDE_REPLY.into()),
            ("FAKE_CLAUDE_RECEIVED".into(), self.received.to_string_lossy().into_owned()),
            ("FAKE_CODEX_RECEIVED".into(), self.received.to_string_lossy().into_owned()),
        ])
    }
}

#[tokio::test]
async fn the_shared_hosts_open_both_saved_providers_in_chat() {
    let world = world().await;
    world.install_codex(FAKE_CODEX);
    let project = world.project("alpha", Some(world.folder.path())).await;
    let claude = world.task(&project, "claude").await;
    let codex = world.task(&project, "codex").await;
    world.step(&claude, "Only", 0, TaskStepState::Open).await;
    world.step(&codex, "Only", 0, TaskStepState::Open).await;
    let config = ClaudeConfig { home: world.home.path().to_path_buf(), ..ClaudeConfig::default() };
    let received = world.home.path().join("received.jsonl");
    let environment = Arc::new(ChatFixtureEnvironment { received: received.clone() });
    let cli = ClaudeCli::new(Some(FAKE_CLAUDE), world.home.path().to_path_buf(), environment);
    let chats = ChatSessionManager::new(world.services.terminal_launch.clone(), SessionLauncher::new(cli, world.broker("http://127.0.0.1:0"), world.telemetry()), world.work_marker(), &config, EventBus::new());
    let terminals = Arc::new(PtyTerminals::new(world.terminals(8)));
    let hosts = Arc::new(SessionHosts::start(terminals, chats, 8));
    let queue = RunQueueService::new(world.services.ctx.clone());
    let runner = RunQueueRunner::start(
        queue.clone(),
        hosts.clone(),
        RunQueueUsage { claude_cli: world.claude_cli(), claude: Arc::new(CountedUsage::default()), codex: world.codex(), antigravity: world.antigravity() },
        world.services.task_work.clone(),
        world.services.steps.clone(),
        world.worktrees().0,
        &world.events,
        rekall_core::system_clock(),
        Duration::from_millis(100),
        Duration::from_millis(50),
    );
    queue.update_settings(RunQueueSettings { skip_permissions: true, model: Some("sonnet"), effort: Some("low"), session_kind: SessionKind::Chat, ..RunQueueSettings::default() }).await.unwrap();
    queue.add(claude.id, QueueLaunch {
        claude_options: Some(ClaudeQueueOptions::new(Some("sonnet"), Some("high")).unwrap()),
        ..QueueLaunch::default()
    }).await.unwrap();
    queue.add(codex.id, QueueLaunch {
        provider: SessionProvider::Codex,
        codex_options: Some(CodexSessionOptions::new(false, Some("gpt-test"), Some("high")).unwrap()),
        ..QueueLaunch::default()
    }).await.unwrap();
    queue.update_settings(RunQueueSettings { skip_permissions: true, model: Some("opus"), effort: Some("max"), session_kind: SessionKind::Chat, ..RunQueueSettings::default() }).await.unwrap();
    runner.start(&queue, None).await.unwrap();

    eventually("the Claude chat prompt", || async { std::fs::read_to_string(&received).is_ok_and(|lines| lines.contains("/rk task:AL-1")) }).await;
    let first = hosts.list().pop().unwrap();
    assert_eq!((first.provider, first.kind), (SessionProvider::Claude, SessionKind::Chat));
    assert_eq!((first.model.as_deref(), first.effort.as_deref(), first.skip_permissions), (Some("sonnet"), Some("high"), true));
    claim(&world, "claude", "Only").await;

    eventually("the Codex chat prompt", || async {
        std::fs::read_to_string(&received).is_ok_and(|lines| lines.contains("Use the $rekall skill with this exact argument line: task:AL-2"))
    }).await;
    eventually("the Codex session is listed", || async { !hosts.list().is_empty() }).await;
    let second = hosts.list().pop().unwrap();
    assert_eq!((second.provider, second.kind), (SessionProvider::Codex, SessionKind::Chat));
    assert_eq!((second.model.as_deref(), second.effort.as_deref(), second.skip_permissions), (Some("gpt-test"), Some("high"), false));
    runner.stop().await.unwrap();
}
