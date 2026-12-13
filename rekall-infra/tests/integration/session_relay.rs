//! A terminal opened by hand moves on to the next session when the step it claimed ended its own,
//! on the provider that session was given.

mod support;

use std::sync::Arc;
use std::time::Duration;

use rekall_core::claude::{InMemoryTerminalHost, SessionKind, SessionProvider, TerminalHost, TerminalMode, TerminalOpening, TerminalTarget};
use rekall_core::queue::RunQueueService;
use rekall_infra::pty::{PtyTerminals, SessionRelay};
use rekall_store::TaskStepState;
use support::{eventually, world};

#[tokio::test]
async fn a_terminal_opened_by_hand_renews_into_the_provider_of_the_next_session() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "grouped").await;
    world.step(&task, "Backend", 0, TaskStepState::Open).await;
    let frontend = world.step(&task, "Frontend", 1, TaskStepState::Open).await;
    world.services.step_bindings.begin_session(frontend.id, true).await.unwrap();
    world.services.step_bindings.choose_session_provider(frontend.id, SessionProvider::Codex).await.unwrap();
    let terminals = Arc::new(InMemoryTerminalHost::new());
    SessionRelay::start(
        terminals.clone(),
        world.services.task_work.clone(),
        RunQueueService::new(world.services.ctx.clone()),
        &world.events,
        Duration::from_millis(10),
    );
    let opened = terminals
        .open(TerminalOpening {
            target: TerminalTarget::Task(task.id),
            provider: SessionProvider::Claude,
            skip_permissions: true,
            model: Some("opus".into()),
            effort: Some("high".into()),
            mode: TerminalMode::Work,
            kind: SessionKind::Terminal,
        })
        .await
        .unwrap();

    world.services.steps.transition(Some("alpha"), "grouped", Some("Backend"), TaskStepState::Claimed).await.unwrap();

    eventually("a session on the next provider", || async { terminals.renewed() == vec![opened.id] }).await;
    let renewed = terminals.list().pop().unwrap();
    assert_eq!((renewed.provider, renewed.model, renewed.effort, renewed.skip_permissions), (SessionProvider::Codex, None, None, true));
}

#[tokio::test]
async fn claiming_the_first_revision_step_starts_the_next_session_in_work_mode() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "report").await;
    let original = world.step(&task, "Export CSV", 0, TaskStepState::Done).await;
    let terminals = Arc::new(PtyTerminals::new(world.terminals(8)));
    SessionRelay::start(
        terminals.clone(),
        world.services.task_work.clone(),
        RunQueueService::new(world.services.ctx.clone()),
        &world.events,
        Duration::from_millis(10),
    );
    let revision = terminals.open(TerminalOpening {
        target: TerminalTarget::Task(task.id),
        provider: SessionProvider::Claude,
        skip_permissions: false,
        model: None,
        effort: None,
        mode: TerminalMode::Revise,
        kind: SessionKind::Terminal,
    }).await.unwrap();
    world.step(&task, "Schedule delivery", 1, TaskStepState::Open).await;
    let editor = world.step(&task, "Schedule editor", 2, TaskStepState::Open).await;
    world.services.step_bindings.begin_session(editor.id, true).await.unwrap();

    world.services.steps.transition(Some("alpha"), "report", Some("Schedule delivery"), TaskStepState::Claimed).await.unwrap();

    eventually("work to resume without replaying the revision", || async {
        terminals.work_session_for(task.id).is_some_and(|view| view.id != revision.id && view.mode == TerminalMode::Work)
    }).await;
    assert_eq!(world.step_state(&task, &original).await, TaskStepState::Done);
    assert_eq!(world.step_state(&task, &editor).await, TaskStepState::Open);
    terminals.close(terminals.work_session_for(task.id).unwrap().id, "done").await.unwrap();
}
