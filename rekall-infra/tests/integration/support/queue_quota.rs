use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use rekall_core::antigravity::{
    AntigravityClient, AntigravityModel, AntigravitySetup, AntigravityUsage,
    AntigravityUsageBucket, AntigravityUsageEvidence,
};
use rekall_core::claude::{
    AntigravitySessionOptions, ClaudeUsageView, CodexSessionOptions, Limit, SessionKind,
    SessionProvider, Severity, TerminalHost, TerminalMode, UsageReader,
};
use rekall_core::codex::{
    CodexClient, CodexLimitReached, CodexModel, CodexSetup, CodexUsage, CodexUsageBucket,
    CodexUsageEvidence, CodexUsageWindow,
};
use rekall_core::queue::{
    ClaudeQueueOptions, QueueLaunch, QueueRunner, RunQueueService, RunQueueSettings,
};
use rekall_core::Clock;
use rekall_infra::queue::{RunQueueRunner, RunQueueUsage};
use rekall_kernel::{Instant, Result};
use rekall_store::{RunQueueItemState, TaskStepState};

use super::support::{eventually, world, World};

use SessionProvider::{Antigravity, Claude, Codex};

pub const DIRECTIONS: [(SessionProvider, SessionProvider); 6] = [
    (Claude, Codex),
    (Claude, Antigravity),
    (Codex, Claude),
    (Codex, Antigravity),
    (Antigravity, Claude),
    (Antigravity, Codex),
];

#[derive(Clone, Copy)]
struct Reading {
    used: f64,
    fetched_at: Instant,
    resets_at: Instant,
}

pub struct QuotaUsage {
    now: Arc<Mutex<Instant>>,
    readings: Mutex<HashMap<SessionProvider, Reading>>,
}

impl QuotaUsage {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            now: Arc::new(Mutex::new(Instant::now())),
            readings: Mutex::new(HashMap::new()),
        })
    }

    pub fn set(&self, provider: SessionProvider, used: f64) {
        let fetched_at = self.now();
        self.readings.lock().unwrap().insert(
            provider,
            Reading {
                used,
                fetched_at,
                resets_at: fetched_at.plus_minutes(2),
            },
        );
    }

    pub fn advance(&self, seconds: i64) {
        let mut now = self.now.lock().unwrap();
        *now = now.plus_seconds(seconds);
    }

    pub fn now(&self) -> Instant {
        *self.now.lock().unwrap()
    }

    fn clock(&self) -> Clock {
        let now = self.now.clone();
        Arc::new(move || *now.lock().unwrap())
    }

    fn reading(&self, provider: SessionProvider) -> Option<Reading> {
        self.readings.lock().unwrap().get(&provider).copied()
    }
}

#[async_trait::async_trait]
impl UsageReader for QuotaUsage {
    async fn current(&self) -> ClaudeUsageView {
        let Some(reading) = self.reading(Claude) else {
            return ClaudeUsageView::unavailable();
        };
        let mut view = ClaudeUsageView::ok(
            vec![Limit {
                key: "session".into(),
                label: "Claude session".into(),
                percent: reading.used,
                severity: Severity::Normal,
                resets_at: Some(reading.resets_at),
            }],
            reading.fetched_at,
        );
        view.included_usage_is_hard_limit = true;
        view
    }

    async fn refresh(&self) -> ClaudeUsageView {
        self.current().await
    }
}

#[async_trait::async_trait]
impl CodexClient for QuotaUsage {
    async fn usage(&self, _refresh: bool) -> CodexUsage {
        let Some(reading) = self.reading(Codex) else {
            return CodexUsage::Unavailable;
        };
        let primary = Some(CodexUsageWindow {
            used_percent: reading.used,
            resets_at: Some(reading.resets_at.epoch_millis() / 1000),
            window_duration_mins: Some(300),
        });
        CodexUsage::Ok {
            primary: primary.clone(),
            secondary: None,
            evidence: Box::new(CodexUsageEvidence {
                fetched_at: Some(reading.fetched_at),
                account: CodexUsageBucket {
                    primary,
                    limit_id: Some("codex".into()),
                    rate_limit_reached_type: (reading.used >= 100.0)
                        .then_some(CodexLimitReached::RateLimitReached),
                    ..Default::default()
                },
                ..Default::default()
            }),
        }
    }

    async fn models(&self) -> Result<Vec<CodexModel>> {
        unreachable!()
    }
    async fn setup(&self) -> Result<CodexSetup> {
        unreachable!()
    }
    async fn install(&self) -> Result<CodexSetup> {
        unreachable!()
    }
}

#[async_trait::async_trait]
impl AntigravityClient for QuotaUsage {
    async fn usage(&self, _refresh: bool) -> AntigravityUsage {
        let Some(reading) = self.reading(Antigravity) else {
            return AntigravityUsage::Unavailable;
        };
        AntigravityUsage::Ok {
            buckets: vec![AntigravityUsageBucket {
                id: "gemini-5h".into(),
                group: "Gemini Models".into(),
                name: "Five Hour Limit Remaining".into(),
                window: "5h".into(),
                used_percent: reading.used,
                resets_at: Some(reading.resets_at),
            }],
            fetched_at: reading.fetched_at,
            evidence: Some(AntigravityUsageEvidence {
                default_model: Some("gemini".into()),
                included_usage_is_hard_limit: true,
            }),
        }
    }

    async fn models(&self) -> Result<Vec<AntigravityModel>> {
        unreachable!()
    }
    async fn setup(&self) -> Result<AntigravitySetup> {
        unreachable!()
    }
    async fn install(&self) -> Result<AntigravitySetup> {
        unreachable!()
    }
}

pub async fn quota_runner(
    world: &World,
    host: Arc<dyn TerminalHost>,
    usage: &Arc<QuotaUsage>,
    kind: SessionKind,
    ceiling: Option<i32>,
) -> (RunQueueService, RunQueueRunner) {
    let queue = RunQueueService::new(world.services.ctx.clone());
    let runner = RunQueueRunner::start(
        queue.clone(),
        host,
        RunQueueUsage {
            claude_cli: world.claude_cli(),
            claude: usage.clone(),
            codex: usage.clone(),
            antigravity: usage.clone(),
        },
        world.services.task_work.clone(),
        world.services.steps.clone(),
        world.worktrees().0,
        &world.events,
        usage.clock(),
        Duration::from_millis(40),
        Duration::from_millis(60),
    );
    queue
        .update_settings(RunQueueSettings {
            ceiling_percent: ceiling,
            skip_permissions: true,
            session_kind: kind,
            auto_switch_provider: Some(true),
            ..RunQueueSettings::default()
        })
        .await
        .unwrap();
    (queue, runner)
}

pub fn chosen_launch(provider: SessionProvider) -> QueueLaunch {
    match provider {
        Claude => QueueLaunch {
            claude_options: Some(ClaudeQueueOptions::new(Some("sonnet"), Some("high")).unwrap()),
            ..QueueLaunch::default()
        },
        Codex => QueueLaunch {
            provider,
            codex_options: Some(
                CodexSessionOptions::new(true, Some("gpt-test"), Some("high")).unwrap(),
            ),
            ..QueueLaunch::default()
        },
        Antigravity => QueueLaunch {
            provider,
            antigravity_options: Some(
                AntigravitySessionOptions::new(true, Some("gemini-test")).unwrap(),
            ),
            ..QueueLaunch::default()
        },
    }
}

pub async fn exercise_live_handoffs(
    kind: SessionKind,
    host_of: impl Fn(&World) -> Arc<dyn TerminalHost>,
) {
    for (from, to) in DIRECTIONS {
        let world = world().await;
        let project = world.project("alpha", Some(world.folder.path())).await;
        let task = world.task(&project, "handoff").await;
        let first = world
            .step(&task, "Earlier claim", 0, TaskStepState::Claimed)
            .await;
        let unfinished = world
            .step(&task, "Partial work", 1, TaskStepState::Open)
            .await;
        let host = host_of(&world);
        let usage = QuotaUsage::new();
        usage.set(from, 10.0);
        usage.set(to, 10.0);
        let (queue, runner) = quota_runner(&world, host.clone(), &usage, kind, None).await;
        let saved = chosen_launch(from);
        queue.add(task.id, saved.clone()).await.unwrap();
        runner.start(&queue, None).await.unwrap();
        eventually(&format!("{from:?} {kind:?} opened"), || async {
            host.has_live_for(task.id)
        })
        .await;
        let outgoing = host.work_session_for(task.id).unwrap();
        assert_eq!((outgoing.provider, outgoing.kind), (from, kind));
        world
            .services
            .steps
            .transition(Some("alpha"), "handoff", Some("2"), TaskStepState::Running)
            .await
            .unwrap();
        let partial = world.folder.path().join("partial.txt");
        std::fs::write(&partial, "saved in the outgoing session").unwrap();

        usage.advance(16);
        usage.set(from, 100.0);
        runner.nudge();
        eventually(&format!("{to:?} replaced {from:?} in {kind:?}"), || async {
            host.work_session_for(task.id)
                .is_some_and(|session| session.provider == to)
        })
        .await;
        let replacement = host.work_session_for(task.id).unwrap();
        assert_ne!(replacement.id, outgoing.id);
        assert!(host.get(outgoing.id).is_none());
        assert_eq!(replacement.kind, outgoing.kind);
        assert_eq!(replacement.working_dir, outgoing.working_dir);
        assert_eq!(replacement.task_id, outgoing.task_id);
        assert_eq!(replacement.skip_permissions, outgoing.skip_permissions);
        assert_eq!(
            (replacement.model, replacement.effort, replacement.mode),
            (None, None, TerminalMode::ResumeQuota)
        );
        assert_eq!(
            std::fs::read_to_string(partial).unwrap(),
            "saved in the outgoing session"
        );
        let steps = world.services.steps.find_by_task(task.id).await.unwrap();
        assert_eq!(
            steps.iter().find(|step| step.id == first.id).unwrap().state,
            TaskStepState::Claimed
        );
        assert_eq!(
            steps
                .iter()
                .find(|step| step.id == unfinished.id)
                .unwrap()
                .state,
            TaskStepState::Open
        );
        eventually("the item records the switch", || async {
            queue.view().await.unwrap().items[0]
                .detail
                .as_deref()
                .is_some_and(|detail| detail.contains("Resuming step 2"))
        })
        .await;
        let item = &queue.view().await.unwrap().items[0];
        assert_eq!(item.state, RunQueueItemState::Running);
        assert_eq!(item.launch, saved);
        let detail = item.detail.as_deref().unwrap();
        assert!(
            detail.contains(from.label()) && detail.contains(to.label()) && detail.contains("100%")
        );
        runner.nudge();
        runner.nudge();
        assert_eq!(host.list().len(), 1);
        runner.stop().await.unwrap();
        runner.shutdown();
    }
}
