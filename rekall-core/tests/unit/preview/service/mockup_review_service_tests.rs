use std::sync::Arc;

use rekall_kernel::{Id, Instant, RekallError};
use rekall_store::{company, project, task, task_step, MockupReviewState, ProjectStatus, TaskStepState};
use sea_orm::{ActiveModelTrait, ActiveValue::Set, IntoActiveModel};

use super::*;
use crate::commit::{AutoCommitService, CommitReferenceService, GitRepositoryInspector};
use crate::preview::{InMemoryPreviewHost, PreviewService};
use crate::review::TaskReviewService;
use crate::step::TaskStepService;
use crate::timeentry::TimeEntryService;
use crate::wrapup::WrapupService;
use crate::{Clock, EventBus};

struct Fixture {
    db: rekall_store::Database,
    ctx: Ctx,
    project_id: Id,
    task: task::Model,
    reviews: MockupReviewService,
    preview: PreviewService,
    wrapups: WrapupService,
    auto_commit: AutoCommitService,
}

async fn fixture(live_preview: bool, clock: Clock) -> Fixture {
    let db = rekall_store::open_in_memory().await.unwrap();
    let now = clock();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&db.conn).await.unwrap();
    let project = project::Model {
        id: Id::random(),
        label: "vega".into(),
        task_key: "VG".into(),
        title: "Vega".into(),
        status: ProjectStatus::Active,
        icon: "folder".into(),
        description: None,
        blueprint_markdown: None,
        repo_folder: None,
        auto_commit: false,
        main_branch: None,
        pull_request_flow: false,
        knowledge_proposals: true,
        review_session_writes: false,
        auto_approve_steps: false,
        live_preview,
        company_id: company.id,
        created_at: now,
        updated_at: now,
    };
    project.clone().into_active_model().insert(&db.conn).await.unwrap();
    let mut task = task::Model::new("preview-ui".into(), "Preview UI".into(), project.id, now);
    task.code = "VG-7".into();
    task.clone().into_active_model().insert(&db.conn).await.unwrap();

    let ctx = Ctx { db: db.conn.clone(), events: EventBus::new(), clock };
    let time_entries = TimeEntryService::new(ctx.clone());
    let steps = TaskStepService::new(ctx.clone(), time_entries.clone());
    let review = TaskReviewService::new(ctx.clone(), time_entries, steps);
    let wrapups = WrapupService::new(ctx.clone(), review, GitRepositoryInspector);
    let auto_commit = AutoCommitService::new(ctx.clone(), CommitReferenceService::new(ctx.clone()));
    let preview = PreviewService::new(ctx.clone(), Arc::new(InMemoryPreviewHost::default()));
    let reviews = MockupReviewService::new(ctx.clone());

    Fixture { db, ctx, project_id: project.id, task, reviews, preview, wrapups, auto_commit }
}

async fn insert_step(fx: &Fixture, title: &str, position: i32, state: TaskStepState) -> task_step::Model {
    let mut step = task_step::Model::new(fx.task.id, title.into(), position, fx.ctx.now());
    step.mark_state(state);
    step.into_active_model().insert(&fx.db.conn).await.unwrap()
}

fn fixed_clock(instant: Instant) -> Clock {
    Arc::new(move || instant)
}

#[tokio::test]
async fn publish_upserts_waiting_with_first_running_step_and_stop_keeps_it() {
    let fixed = Instant::parse("2026-12-17T12:00:00Z").unwrap();
    let fx = fixture(true, fixed_clock(fixed)).await;
    insert_step(&fx, "Done step", 0, TaskStepState::Done).await;
    let first_running = insert_step(&fx, "Mockup step", 1, TaskStepState::Running).await;
    insert_step(&fx, "Second running", 2, TaskStepState::Running).await;

    let session = fx.preview.publish_for_task(None, "VG-7").await.unwrap();
    let stored = fx.reviews.find(fx.task.id).await.unwrap().expect("review persisted");
    assert_eq!(stored.state, MockupReviewState::Waiting);
    assert_eq!(stored.step_id, Some(first_running.id));
    assert_eq!(stored.revision, session.revision);
    assert_eq!(stored.approved_path, None);
    assert_eq!(stored.updated_at, fixed);

    fx.preview.stop_for_task(None, "VG-7").await.unwrap();
    let after_stop = fx.reviews.find(fx.task.id).await.unwrap().expect("stop keeps review");
    assert_eq!(after_stop, stored);
}

#[tokio::test]
async fn approving_lifts_hold_and_republishing_holds_again() {
    let fixed = Instant::parse("2026-12-17T12:00:00Z").unwrap();
    let fx = fixture(true, fixed_clock(fixed)).await;
    let first = fx.preview.publish_for_task(None, "VG-7").await.unwrap();

    let approved = fx.reviews.mark_approved(fx.task.id, first.revision, "/tmp/approved".into()).await.unwrap();
    assert_eq!(approved.state, MockupReviewState::Approved);
    assert_eq!(approved.approved_path.as_deref(), Some("/tmp/approved"));

    let second = fx.preview.publish_for_task(None, "VG-7").await.unwrap();
    let waiting = fx.reviews.find(fx.task.id).await.unwrap().unwrap();
    assert_eq!(waiting.state, MockupReviewState::Waiting);
    assert_eq!(waiting.revision, second.revision);
    assert_eq!(waiting.approved_path, None);
}

#[tokio::test]
async fn stepless_task_cannot_be_claimed_by_wrapup_while_held() {
    let fx = fixture(true, fixed_clock(Instant::parse("2026-12-17T12:00:00Z").unwrap())).await;
    let session = fx.preview.publish_for_task(None, "VG-7").await.unwrap();

    let err = fx.wrapups.write_claim_by_anchor(None, "VG-7", "Done.", &fx.auto_commit, None).await.unwrap_err();
    assert!(matches!(err, RekallError::Conflict(_)), "expected conflict, got {err:?}");
    assert!(fx.wrapups.find(fx.task.id).await.unwrap().is_none());

    fx.reviews.mark_approved(fx.task.id, session.revision, "/tmp/approved".into()).await.unwrap();
    let (written, _) = fx.wrapups.write_claim_by_anchor(None, "VG-7", "Done.", &fx.auto_commit, None).await.unwrap();
    assert_eq!(written.wrapup.body_markdown, "Done.");
}

#[tokio::test]
async fn wrapup_on_task_with_steps_is_still_written_while_held() {
    let fx = fixture(true, fixed_clock(Instant::parse("2026-12-17T12:00:00Z").unwrap())).await;
    insert_step(&fx, "Mockup step", 0, TaskStepState::Running).await;
    fx.preview.publish_for_task(None, "VG-7").await.unwrap();

    let (written, _) = fx.wrapups.write_claim_by_anchor(None, "VG-7", "Progress.", &fx.auto_commit, None).await.unwrap();
    assert_eq!(written.wrapup.body_markdown, "Progress.");
}

#[tokio::test]
async fn disabling_live_preview_lifts_the_wrapup_hold() {
    let fx = fixture(true, fixed_clock(Instant::parse("2026-12-17T12:00:00Z").unwrap())).await;
    fx.preview.publish_for_task(None, "VG-7").await.unwrap();
    project::ActiveModel { id: Set(fx.project_id), live_preview: Set(false), ..Default::default() }
        .update(&fx.db.conn)
        .await
        .unwrap();

    let (written, _) = fx.wrapups.write_claim_by_anchor(None, "VG-7", "Done.", &fx.auto_commit, None).await.unwrap();
    assert_eq!(written.wrapup.body_markdown, "Done.");
}
