//! The PTY terminal manager against a stand-in `claude`: launch arguments, what an ended session
//! releases, input and output, the exit path, the cap, and the refusals.

mod support;

use rekall_core::claude::{SessionKind, SessionProvider, TerminalOpening};

use std::sync::Arc;

use rekall_kernel::RekallError;
use rekall_store::TaskStepState;
use rekall_core::claude::TerminalMode;
use rekall_core::knowledge::PageDiscussionTarget;
use rekall_kernel::Id;
use rekall_diagram::DiagramKind;
use rekall_core::claude::TerminalTarget;
use rekall_core::telemetry::TelemetryChange;
use support::{eventually, world, Recorder};

fn opening_on(target: TerminalTarget) -> TerminalOpening {
    TerminalOpening {
        target,
        provider: SessionProvider::Claude,
        skip_permissions: false,
        model: None,
        effort: None,
        mode: TerminalMode::Work,
        kind: SessionKind::Terminal,
    }
}

#[tokio::test]
async fn a_terminal_starts_claude_in_the_project_folder_with_rk_typed_and_echoes_input() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let mut ended = terminals.subscribe_ended();

    let view = terminals.open(TerminalOpening { skip_permissions: true, model: Some("opus".into()), effort: Some("bogus".into()), ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();
    assert_eq!(view.task_id, Some(task.id));
    assert_eq!(view.project_id, project.id);
    assert_eq!(view.anchors, "task:AL-1");
    assert!(view.skip_permissions);
    assert_eq!(view.model.as_deref(), Some("opus"));
    assert_eq!(view.effort, None, "an effort level the settings do not offer is dropped");
    assert!(view.live);
    let started = world.step(&task, "First", 0, TaskStepState::Running).await;

    let recorder = Arc::new(Recorder::default());
    let (_, token) = terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the launch arguments", || async {
        recorder.text().contains("ARGS:--dangerously-skip-permissions --model opus /rk task:AL-1")
    })
    .await;

    terminals.write(view.id, b"hello\n").unwrap();
    eventually("the echoed line", || async { recorder.text().contains("GOT:hello") }).await;

    // A second open on the same task is routed to the live terminal, with its `/rk` line typed in.
    let again = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    assert_eq!(again.id, view.id);
    assert_eq!(terminals.live_count(), 1);
    eventually("the typed work line", || async { recorder.text().contains("GOT:/rk task:AL-1") }).await;

    terminals.write(view.id, b"exit\n").unwrap();
    let end = tokio::time::timeout(std::time::Duration::from_secs(5), ended.recv()).await.unwrap().unwrap();
    assert_eq!(end.terminal_id, view.id);
    assert_eq!(end.task_id, Some(task.id));
    eventually("the end notice", || async { recorder.ended.lock().unwrap().is_some() }).await;
    assert_eq!(*recorder.ended.lock().unwrap(), Some((3, "claude exited with code 3".to_string())));
    assert_eq!(terminals.live_count(), 0);
    assert_eq!(world.step_state(&task, &started).await, TaskStepState::Open, "the step it left running goes back");
    terminals.detach(view.id, token);

    assert!(matches!(terminals.write(view.id, b"late\n"), Err(RekallError::Conflict(_))));
}

#[tokio::test]
async fn a_plan_terminal_opens_on_the_task_with_the_plan_line_and_a_plan_on_a_live_one_is_typed_into_it() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);

    let view = terminals.open(TerminalOpening { mode: TerminalMode::Plan, ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();

    let recorder = Arc::new(Recorder::default());
    let (_, token) = terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the plan line", || async { recorder.text().contains("ARGS:/rk task:AL-1 plan") }).await;
    terminals.detach(view.id, token);
    terminals.close(view.id, "done").await;

    let working = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    let recorder = Arc::new(Recorder::default());
    let (_, token) = terminals.attach(working.id, recorder.clone()).unwrap();
    eventually("the work line", || async { recorder.text().contains("ARGS:/rk task:AL-1") }).await;

    let planned = terminals.open(TerminalOpening { mode: TerminalMode::Plan, ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();
    assert_eq!(planned.id, working.id, "a plan on a task with a live session reuses it");
    eventually("the typed plan line", || async { recorder.text().contains("GOT:/rk task:AL-1 plan") }).await;
    assert_eq!(terminals.live_count(), 1);
    terminals.detach(working.id, token);
    terminals.close(working.id, "done").await;
}

async fn running_thread_entry(world: &support::World, task: &rekall_store::task::Model) {
    use rekall_store::{task_feedback, FeedbackKind};
    use sea_orm::{ActiveModelTrait, IntoActiveModel};
    let now = rekall_kernel::Instant::now();
    let mut entry = task_feedback::Model::new(task.id, 1, FeedbackKind::Implementation, "before".into(), "fix it".into(), now);
    entry.take(1, now);
    entry.into_active_model().insert(world.db()).await.unwrap();
}

async fn thread_entry_state(world: &support::World, task: &rekall_store::task::Model) -> rekall_store::FeedbackState {
    rekall_store::repository::task_feedback::find_by_seq(world.db(), task.id, 1).await.unwrap().unwrap().state
}

async fn review_state(world: &support::World, task: &rekall_store::task::Model) -> TaskStepState {
    rekall_store::repository::task::find_by_id(world.db(), task.id).await.unwrap().unwrap().review_state
}

#[tokio::test]
async fn a_discuss_terminal_on_a_task_with_no_checklist_marks_nothing_running_and_takes_no_snapshot() {
    use sea_orm::{ActiveModelTrait, IntoActiveModel, Set};
    let world = world().await;
    let folder = world.folder.path();
    git_in(folder, &["init", "-q", "-b", "main"]);
    let mut project = world.project("alpha", Some(folder)).await.into_active_model();
    project.auto_commit = Set(true);
    let project = project.update(world.db()).await.unwrap();
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);

    let view = terminals.open(TerminalOpening { mode: TerminalMode::Discuss, ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();

    let recorder = Arc::new(Recorder::default());
    terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the discuss line", || async { recorder.text().contains("ARGS:/rk task:AL-1 discuss") }).await;
    assert_eq!(review_state(&world, &task).await, TaskStepState::Open);
    let snapshot = rekall_store::repository::step_snapshot::find(world.db(), task.id, None).await.unwrap();
    assert!(snapshot.is_none());
    terminals.close(view.id, "done").await;
}

#[tokio::test]
async fn a_discuss_terminal_releases_nothing_however_it_ends() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let closed = world.task(&project, "one").await;
    let exited = world.task(&project, "two").await;
    let shut_down = world.task(&project, "three").await;
    let terminals = world.terminals(8);
    let mut ended = terminals.subscribe_ended();
    let mut views = Vec::new();
    for task in [&closed, &exited, &shut_down] {
        running_thread_entry(&world, task).await;
        let opening = TerminalOpening { mode: TerminalMode::Discuss, ..opening_on(TerminalTarget::Task(task.id)) };
        views.push(terminals.open(opening).await.unwrap());
    }

    terminals.close(views[0].id, "done").await;
    terminals.write(views[1].id, b"exit\n").unwrap();
    for _ in 0..2 {
        tokio::time::timeout(std::time::Duration::from_secs(5), ended.recv()).await.unwrap().unwrap();
    }
    terminals.shutdown().await;

    for task in [&closed, &exited, &shut_down] {
        assert_eq!(thread_entry_state(&world, task).await, rekall_store::FeedbackState::Running, "{}", task.label);
    }
}

#[tokio::test]
async fn a_discuss_terminal_never_given_work_leaves_a_running_step_running() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let discussion = terminals.open(TerminalOpening { mode: TerminalMode::Discuss, ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();
    let started = world.step(&task, "First", 0, TaskStepState::Running).await;

    terminals.close(discussion.id, "done").await;

    assert_eq!(world.step_state(&task, &started).await, TaskStepState::Running);
}

#[tokio::test]
async fn a_discuss_terminal_later_given_run_here_releases_the_running_step_when_it_ends() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let discussion = terminals.open(TerminalOpening { mode: TerminalMode::Discuss, ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();
    let working = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    assert_eq!(working.id, discussion.id);
    let started = world.step(&task, "First", 0, TaskStepState::Running).await;

    terminals.close(discussion.id, "done").await;

    assert_eq!(world.step_state(&task, &started).await, TaskStepState::Open);
}

#[tokio::test]
async fn a_discuss_open_on_a_task_with_a_live_session_is_typed_into_it_and_leaves_a_running_step_alone() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let working = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    let recorder = Arc::new(Recorder::default());
    terminals.attach(working.id, recorder.clone()).unwrap();
    let started = world.step(&task, "First", 0, TaskStepState::Running).await;

    let discussion = terminals.open(TerminalOpening { mode: TerminalMode::Discuss, ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();

    assert_eq!(discussion.id, working.id);
    eventually("the typed discuss line", || async { recorder.text().contains("GOT:/rk task:AL-1 discuss") }).await;
    assert_eq!(world.step_state(&task, &started).await, TaskStepState::Running);
    terminals.close(working.id, "done").await;
}

#[tokio::test]
async fn a_generate_terminal_on_a_project_alone_carries_no_task_and_marks_nothing_running() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let mode = TerminalMode::Generate { request: "the order flow".into(), kinds: vec![DiagramKind::Sequence, DiagramKind::State] };

    let view = terminals.open(TerminalOpening { mode, ..opening_on(TerminalTarget::Project(project.id)) }).await.unwrap();
    assert_eq!((view.project_id, view.task_id, view.task_code.clone()), (project.id, None, None));
    assert_eq!(view.anchors, "project:alpha");
    assert!(!terminals.has_live_terminal_for(task.id), "a project terminal is not on any task");

    let recorder = Arc::new(Recorder::default());
    let (_, token) = terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the generate line", || async {
        recorder.text().contains("ARGS:/rk project:alpha generate kinds:sequence,state \"the order flow\"")
    })
    .await;
    terminals.detach(view.id, token);
    terminals.close(view.id, "done").await;
}

#[tokio::test]
async fn an_explain_terminal_on_a_project_alone_asks_for_a_walkthrough() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let terminals = world.terminals(8);
    let mode = TerminalMode::Explain { request: "how an order is placed".into() };

    let view = terminals.open(TerminalOpening { mode, ..opening_on(TerminalTarget::Project(project.id)) }).await.unwrap();
    assert_eq!((view.task_id, view.anchors.as_str()), (None, "project:alpha"));

    let recorder = Arc::new(Recorder::default());
    let (_, token) = terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the explain line", || async { recorder.text().contains("ARGS:/rk project:alpha explain \"how an order is placed\"") }).await;
    terminals.detach(view.id, token);
    terminals.close(view.id, "done").await;
}

#[tokio::test]
async fn closing_a_terminal_kills_it_announces_the_end_and_releases_the_task() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let mut ended = terminals.subscribe_ended();

    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    let recorder = Arc::new(Recorder::default());
    terminals.attach(view.id, recorder.clone()).unwrap();
    assert!(terminals.has_live_terminal_for(task.id));

    let closed = terminals.close(view.id, "Closed from the console.").await.unwrap();
    assert_eq!(closed.id, view.id);
    assert_eq!(ended.recv().await.unwrap().terminal_id, view.id);
    let (_, detail) = recorder.ended.lock().unwrap().clone().unwrap();
    assert_eq!(detail, "Closed from the console.");
    assert!(!terminals.has_live_terminal_for(task.id));
    assert!(terminals.close(view.id, "again").await.is_none(), "closing is idempotent");
}

#[tokio::test]
async fn closing_a_work_terminal_puts_the_step_it_left_running_back_to_open() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    let started = world.step(&task, "First", 0, TaskStepState::Running).await;

    terminals.close(view.id, "done").await;

    assert_eq!(world.step_state(&task, &started).await, TaskStepState::Open);
}

#[tokio::test]
async fn a_late_pane_is_repainted_from_the_scrollback() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();

    let first = Arc::new(Recorder::default());
    terminals.attach(view.id, first.clone()).unwrap();
    terminals.write(view.id, b"before\n").unwrap();
    eventually("the first echo", || async { first.text().contains("GOT:before") }).await;

    let late = Arc::new(Recorder::default());
    terminals.attach(view.id, late.clone()).unwrap();
    assert!(late.text().contains("ARGS:/rk task:AL-1"));
    assert!(late.text().contains("GOT:before"));
    terminals.shutdown().await;
    assert_eq!(late.ended.lock().unwrap().clone().unwrap().1, "The app was shutting down.");
    assert_eq!(terminals.live_count(), 0);
}

#[tokio::test]
async fn a_late_pane_holds_the_repaint_kick_long_enough_for_the_process_to_see_it() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    let first = Arc::new(Recorder::default());
    terminals.attach(view.id, first.clone()).unwrap();
    terminals.resize(view.id, 100, 30);
    eventually("the launch arguments", || async { first.text().contains("ARGS:") }).await;

    // A pane switching to this session sends the size the PTY already has: only the kick repaints.
    terminals.attach(view.id, Arc::new(Recorder::default())).unwrap();
    terminals.resize(view.id, 100, 30);
    terminals.write(view.id, b"size\n").unwrap();
    eventually("the shrunk size", || async { first.text().contains("SIZE:29 100") }).await;

    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    terminals.write(view.id, b"size\n").unwrap();
    eventually("the restored size", || async { first.text().contains("SIZE:30 100") }).await;
    terminals.shutdown().await;
}

#[tokio::test]
async fn a_resize_during_the_repaint_kick_outlives_its_restore() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();
    let first = Arc::new(Recorder::default());
    terminals.attach(view.id, first.clone()).unwrap();
    eventually("the launch arguments", || async { first.text().contains("ARGS:") }).await;

    terminals.attach(view.id, Arc::new(Recorder::default())).unwrap();
    terminals.resize(view.id, 120, 40);
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    terminals.write(view.id, b"size\n").unwrap();
    eventually("the pane's size", || async { first.text().contains("SIZE:40 120") }).await;
    terminals.shutdown().await;
}

#[tokio::test]
async fn opens_past_the_cap_a_missing_folder_or_a_missing_cli_are_refused() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let one = world.task(&project, "one").await;
    let two = world.task(&project, "two").await;
    let terminals = world.terminals(1);
    terminals.open(opening_on(TerminalTarget::Task(one.id))).await.unwrap();
    let refused = terminals.open(opening_on(TerminalTarget::Task(two.id))).await.unwrap_err();
    assert_eq!(refused.message(), "Rekall is already running 1 terminals. Close one before opening another.");
    terminals.shutdown().await;

    let gone = world.project("beta", Some(&world.folder.path().join("missing"))).await;
    let task = world.task(&gone, "one").await;
    let refused = world.terminals(8).open(opening_on(TerminalTarget::Task(task.id))).await.unwrap_err();
    assert!(matches!(refused, RekallError::Conflict(_)));
    assert!(refused.message().ends_with("is not there. Set it again on the project page."), "{}", refused.message());

    std::fs::remove_file(&world.claude).unwrap();
    let refused = world.terminals(8).open(opening_on(TerminalTarget::Task(two.id))).await.unwrap_err();
    assert_eq!(
        refused.message(),
        "Claude Code's command line tool isn't on this machine. Install it, then try again."
    );
}

#[tokio::test]
async fn a_terminal_starts_claude_with_the_trace_variables_while_tracing_is_on() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let change = TelemetryChange {
        enabled: true,
        host: Some("http://localhost:3000".into()),
        public_key: Some("pk-lf-one".into()),
        log_content: false,
        secret_key: Some("sk-lf-two".into()),
    };
    world.telemetry().change(change).await.unwrap();
    let terminals = world.terminals(8);

    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();

    let recorder = Arc::new(Recorder::default());
    terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the trace endpoint and tags", || async {
        recorder.text().contains("OTEL:http://localhost:3000/api/public/otel:rekall.project=alpha,rekall.task=AL-1")
    })
    .await;
}

#[tokio::test]
async fn a_terminal_starts_claude_without_trace_variables_until_tracing_is_set_up() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);

    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();

    let recorder = Arc::new(Recorder::default());
    terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the empty trace variables", || async { recorder.text().contains("OTEL:none:none") }).await;
}

fn git_in(folder: &std::path::Path, args: &[&str]) {
    let status = std::process::Command::new("git").arg("-C").arg(folder).args(args).status().unwrap();
    assert!(status.success(), "git {args:?} failed");
}

async fn snapshot_paths(world: &support::World, task: &rekall_store::task::Model) -> Option<Vec<String>> {
    let snapshot = rekall_store::repository::step_snapshot::find(world.db(), task.id, None).await.unwrap()?;
    let files = rekall_store::repository::step_snapshot::files_of(world.db(), snapshot.id).await.unwrap();
    Some(files.into_iter().map(|file| file.path).collect())
}

#[tokio::test]
async fn work_that_starts_running_is_snapshotted_once_and_again_only_after_it_is_released() {
    use sea_orm::{ActiveModelTrait, IntoActiveModel, Set};
    let world = world().await;
    let folder = world.folder.path();
    git_in(folder, &["init", "-q", "-b", "main"]);
    std::fs::write(folder.join("before.txt"), "already dirty").unwrap();
    let project = world.project("alpha", Some(folder)).await;
    let mut enabled = project.into_active_model();
    enabled.auto_commit = Set(true);
    let project = enabled.update(world.db()).await.unwrap();
    let task = world.task(&project, "one").await;
    let marker = world.work_marker();

    marker.mark_review_running(Some(task.id)).await;
    std::fs::write(folder.join("during.txt"), "the session's own file").unwrap();
    marker.mark_review_running(Some(task.id)).await;
    assert_eq!(snapshot_paths(&world, &task).await, Some(vec!["before.txt".to_string()]));

    marker.release_review_and_thread(Some(task.id)).await;
    marker.mark_review_running(Some(task.id)).await;
    assert_eq!(snapshot_paths(&world, &task).await, Some(vec!["before.txt".to_string(), "during.txt".to_string()]));
}

#[tokio::test]
async fn an_ended_session_gives_back_the_entries_it_never_answered() {
    use rekall_store::{task_feedback, FeedbackKind, FeedbackState};
    use sea_orm::{ActiveModelTrait, IntoActiveModel};
    let world = world().await;
    let project = world.project("alpha", None).await;
    let task = world.task(&project, "one").await;
    let mut entry = task_feedback::Model::new(task.id, 1, FeedbackKind::Implementation, "before".into(), "fix it".into(), rekall_kernel::Instant::now());
    entry.take(1, rekall_kernel::Instant::now());
    entry.into_active_model().insert(world.db()).await.unwrap();
    let marker = world.work_marker();

    marker.release_review_and_thread(Some(task.id)).await;

    let given_back = rekall_store::repository::task_feedback::find_by_seq(world.db(), task.id, 1).await.unwrap().unwrap();
    assert_eq!((given_back.state, given_back.pass), (FeedbackState::Pending, None));
}

#[tokio::test]
async fn either_provider_refines_in_a_new_or_live_terminal_without_marking_work() {
    let world = world().await;
    world.install_codex(support::STUB_CLAUDE);
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);

    for (provider, launch_flags, prompt) in [
        (SessionProvider::Claude, "", "/rk task:AL-1 refine"),
        (SessionProvider::Codex, "--no-daemon ", "Use the $rekall skill with this exact argument line: task:AL-1 refine"),
    ] {
        let opening = TerminalOpening { provider, mode: TerminalMode::Refine, ..opening_on(TerminalTarget::Task(task.id)) };
        let view = terminals.open(opening.clone()).await.unwrap();
        let recorder = Arc::new(Recorder::default());
        terminals.attach(view.id, recorder.clone()).unwrap();
        eventually("the first refinement prompt", || async { recorder.text().contains(&format!("ARGS:{launch_flags}{prompt}")) }).await;

        let reused = terminals.open(opening).await.unwrap();
        assert_eq!((reused.id, reused.provider), (view.id, provider));
        eventually("the reused refinement prompt", || async { recorder.text().contains(&format!("GOT:{prompt}")) }).await;
        assert_eq!(review_state(&world, &task).await, TaskStepState::Open);
        terminals.close(view.id, "done").await.unwrap();
    }
}

#[tokio::test]
async fn codex_runs_the_rekall_skill_and_keeps_its_choices_on_renewal() {
    let world = world().await;
    world.install_codex(support::STUB_CLAUDE);
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);
    let opening = TerminalOpening {
        provider: SessionProvider::Codex,
        skip_permissions: true,
        model: Some("gpt-test".into()),
        effort: Some("high".into()),
        ..opening_on(TerminalTarget::Task(task.id))
    };
    let first = terminals.open(opening.clone()).await.unwrap();
    let recorder = Arc::new(Recorder::default());
    terminals.attach(first.id, recorder.clone()).unwrap();
    eventually("Codex arguments", || async {
        recorder.text().contains("ARGS:--no-daemon --dangerously-bypass-approvals-and-sandbox --model gpt-test -c model_reasoning_effort=\"high\" Use the $rekall skill with this exact argument line: task:AL-1")
    }).await;

    let refusal = terminals.open(TerminalOpening { provider: SessionProvider::Claude, ..opening }).await.unwrap_err();
    assert!(matches!(refusal, RekallError::Conflict(_)));
    let next = terminals.renew_session(first.id, None).await.unwrap();
    assert_ne!(next.id, first.id);
    assert_eq!(next.provider, SessionProvider::Codex);
    assert_eq!(next.model, first.model);
    assert_eq!(next.effort, first.effort);
    assert_eq!(next.skip_permissions, first.skip_permissions);
    terminals.close(next.id, "done").await;
}

fn discussing(project_id: Id, target: PageDiscussionTarget) -> TerminalOpening {
    TerminalOpening { mode: TerminalMode::DiscussPage { target }, ..opening_on(TerminalTarget::Project(project_id)) }
}

#[tokio::test]
async fn knowledge_page_discussion_terminal_types_the_page_line_and_carries_the_target_without_marking_work() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let terminals = world.terminals(8);
    let target = PageDiscussionTarget::Page { id: Id::random() };

    let view = terminals.open(discussing(project.id, target)).await.unwrap();

    assert_eq!((view.task_id, view.anchors.as_str(), view.discussion), (None, "project:alpha", Some(target)));
    let recorder = Arc::new(Recorder::default());
    terminals.attach(view.id, recorder.clone()).unwrap();
    let PageDiscussionTarget::Page { id } = target else { unreachable!() };
    eventually("the page discussion line", || async { recorder.text().contains(&format!("ARGS:/rk project:alpha discuss page:{id}")) }).await;
    terminals.close(view.id, "done").await;
}

#[tokio::test]
async fn knowledge_page_discussion_terminal_reopened_on_the_same_change_keeps_its_session_and_prompt() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let terminals = world.terminals(8);
    let target = PageDiscussionTarget::Change { id: Id::random() };
    let view = terminals.open(discussing(project.id, target)).await.unwrap();
    let recorder = Arc::new(Recorder::default());
    terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the first line", || async { recorder.text().contains("ARGS:/rk project:alpha discuss change:") }).await;

    let reused = terminals.open(discussing(project.id, target)).await.unwrap();

    assert_eq!((reused.id, reused.discussion), (view.id, Some(target)));
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    assert!(!recorder.text().contains("GOT:/rk project:alpha discuss"), "the opening line is not typed a second time");
    terminals.close(view.id, "done").await;
}

#[tokio::test]
async fn knowledge_page_discussion_terminal_refuses_another_subject_or_mode_in_either_direction() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let terminals = world.terminals(8);
    let page = PageDiscussionTarget::Page { id: Id::random() };
    let discussion = terminals.open(discussing(project.id, page)).await.unwrap();

    let other_page = terminals.open(discussing(project.id, PageDiscussionTarget::Page { id: Id::random() })).await.unwrap_err();
    let other_mode = terminals.open(TerminalOpening { mode: TerminalMode::Inventory, ..opening_on(TerminalTarget::Project(project.id)) }).await.unwrap_err();
    assert!(matches!(other_page, RekallError::Conflict(_)) && matches!(other_mode, RekallError::Conflict(_)));
    terminals.close(discussion.id, "done").await;

    let inventory = terminals.open(TerminalOpening { mode: TerminalMode::Inventory, ..opening_on(TerminalTarget::Project(project.id)) }).await.unwrap();
    let discussing_over_it = terminals.open(discussing(project.id, page)).await.unwrap_err();
    assert!(matches!(discussing_over_it, RekallError::Conflict(_)));
    terminals.close(inventory.id, "done").await;
}

#[tokio::test]
async fn a_knowledge_discussion_terminal_types_its_line_once_however_often_it_is_asked() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let terminals = world.terminals(8);
    let opening = TerminalOpening { mode: TerminalMode::DiscussKnowledge, ..opening_on(TerminalTarget::Project(project.id)) };
    let view = terminals.open(opening.clone()).await.unwrap();
    let recorder = Arc::new(Recorder::default());
    terminals.attach(view.id, recorder.clone()).unwrap();
    eventually("the knowledge discussion line", || async { recorder.text().contains("ARGS:/rk project:alpha discuss knowledge") }).await;

    let reused = terminals.open(opening).await.unwrap();

    assert_eq!(reused.id, view.id);
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    assert!(!recorder.text().contains("GOT:/rk project:alpha discuss"), "the opening line is not typed a second time");
    terminals.close(view.id, "done").await;
}

#[tokio::test]
async fn a_plan_terminal_reports_works_steps_false_until_work_is_typed_into_it() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);

    let planning = terminals.open(TerminalOpening { mode: TerminalMode::Plan, ..opening_on(TerminalTarget::Task(task.id)) }).await.unwrap();
    assert!(!planning.works_steps);

    let working = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();

    assert_eq!(working.id, planning.id);
    assert!(working.works_steps);
}

#[tokio::test]
async fn a_work_terminal_reports_works_steps_true() {
    let world = world().await;
    let project = world.project("alpha", Some(world.folder.path())).await;
    let task = world.task(&project, "one").await;
    let terminals = world.terminals(8);

    let view = terminals.open(opening_on(TerminalTarget::Task(task.id))).await.unwrap();

    assert!(view.works_steps);
}
