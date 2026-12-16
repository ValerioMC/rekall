use rekall_kernel::Instant;
use rekall_store::{commit_reference, company, external_connection, project, project_connection, task_step, task_tracker_link, ConnectionKind, ProjectStatus, TaskStepState};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use super::*;
use crate::connection::{InMemorySecretStore, ScriptedPullRequestHost, ScriptedTaskTracker, Secret, SecretStore};
use crate::picture::{InMemoryPictureStore, PicturePath};
use crate::worktree::ScriptedWorktreeHost;
use crate::EventBus;

struct World {
    service: TaskPullRequestService,
    git: Arc<ScriptedWorktreeHost>,
    host: Arc<ScriptedPullRequestHost>,
    tracker: Arc<ScriptedTaskTracker>,
    pictures: Arc<InMemoryPictureStore>,
    ctx: Ctx,
    project_id: Id,
}

async fn world(pull_request_flow: bool) -> World {
    let database = rekall_store::open_in_memory().await.unwrap();
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&ctx.db).await.unwrap();
    let project = project::Model {
        id: Id::random(), label: "app".into(), title: "App".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: Some("/work/app".into()), auto_commit: true, main_branch: Some("main".into()), pull_request_flow, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: String::new(),
        company_id: company.id, created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(&ctx.db).await.unwrap();
    let mut connection = external_connection::Model::new("github".into(), "GitHub".into(), ConnectionKind::Github, Some("https://github.com".into()), now);
    connection.secret_set_at = Some(now);
    connection.clone().into_active_model().insert(&ctx.db).await.unwrap();
    let mut binding = project_connection::Model::new(project.id, connection.id, "github".into(), Some("acme/app".into()), now);
    binding.task_manager = true;
    binding.clone().into_active_model().insert(&ctx.db).await.unwrap();
    let secrets = Arc::new(InMemorySecretStore::new());
    secrets.put(&connection.secret_ref, &Secret::new("token")).unwrap();
    let tracker = Arc::new(ScriptedTaskTracker::new());
    let pictures = Arc::new(InMemoryPictureStore::new());
    let uploads = TrackerPictureService::new(ctx.clone(), pictures.clone(), tracker.clone());
    let issues = TaskTrackerService::new(ctx.clone(), secrets, tracker.clone(), uploads.clone());
    let git = Arc::new(ScriptedWorktreeHost::new());
    let host = Arc::new(ScriptedPullRequestHost::new());
    let layout = WorktreeLayout::new(std::path::PathBuf::from("/worktrees"));
    let service = TaskPullRequestService::new(ctx.clone(), issues, uploads, git.clone(), host.clone(), layout);
    World { service, git, host, tracker, pictures, ctx, project_id: project.id }
}

impl World {
    async fn claimed_task(&self, label: &str) -> task::Model {
        let mut task = task::Model::new(label.into(), format!("Task {label}"), self.project_id, Instant::now());
        task.description = Some("Do it.".into());
        task.mark_review_state(TaskStepState::Claimed);
        task.clone().into_active_model().insert(&self.ctx.db).await.unwrap();
        task
    }

    async fn stored(&self, task: &task::Model) -> Option<task_pull_request::Model> {
        repo::task_pull_request::find_of_task(&self.ctx.db, task.id).await.unwrap()
    }
}

#[tokio::test]
async fn the_first_claim_pushes_the_branch_and_opens_one_pull_request_that_the_task_keeps() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;

    world.service.open_if_claimed(task.id).await.unwrap();

    assert_eq!(world.git.pushed(), ["rekall/report"]);
    let opened = world.host.opened();
    assert_eq!(opened.len(), 1);
    assert_eq!((opened[0].head.as_str(), opened[0].base.as_str(), opened[0].title.as_str(), opened[0].body.as_str()), ("rekall/report", "main", "Task report", "Do it."));
    let stored = world.stored(&task).await.unwrap();
    assert_eq!((stored.number, stored.url.as_deref(), stored.failure), (Some(1), Some("https://github.com/pull/1"), None));
}

#[tokio::test]
async fn a_second_claim_opens_no_other_pull_request_and_only_pushes_the_branch_again() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;
    world.service.open_if_claimed(task.id).await.unwrap();

    world.service.open_if_claimed(task.id).await.unwrap();

    assert_eq!(world.host.opened().len(), 1);
    assert_eq!(world.stored(&task).await.unwrap().number, Some(1));
}

#[tokio::test]
async fn a_refused_push_stores_the_reason_and_opens_nothing() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;
    world.git.refuse_push("rekall/report", "remote: Permission denied");

    world.service.open_if_claimed(task.id).await.unwrap();

    assert!(world.host.opened().is_empty());
    let stored = world.stored(&task).await.unwrap();
    assert_eq!((stored.number, stored.failure.as_deref()), (None, Some("The push of rekall/report was refused: remote: Permission denied")));
}

#[tokio::test]
async fn a_host_that_fails_is_kept_as_the_reason_and_cleared_by_the_pull_request_that_follows() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;
    world.host.fail_with(TrackerFailure::Rejected { status: 401 });

    world.service.open_if_claimed(task.id).await.unwrap();
    assert!(world.stored(&task).await.unwrap().failure.unwrap().contains("HTTP 401"));
    world.host.recover();
    world.service.open_if_claimed(task.id).await.unwrap();

    let stored = world.stored(&task).await.unwrap();
    assert_eq!((stored.number, stored.failure), (Some(1), None));
}

#[tokio::test]
async fn the_body_names_the_issue_and_lists_the_commits_by_step() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;
    let now = Instant::now();
    let link = task_tracker_link::Model { task_id: task.id, issue_key: Some("12".into()), issue_url: None, sync_error: None, synced_fingerprint: None, created_at: now, updated_at: now };
    repo::task_tracker_link::save(&world.ctx.db, link).await.unwrap();
    let step = task_step::Model::new(task.id, "Add the port".into(), 0, now);
    step.clone().into_active_model().insert(&world.ctx.db).await.unwrap();
    let commit = commit_reference::Model { id: Id::random(), task_id: task.id, step_id: Some(step.id), component_id: None, commit_hash: "d044a3b1f2e9".into(), comment: "feat: Add the port".into(), diff: None, in_context: false, created_at: now };
    commit.into_active_model().insert(&world.ctx.db).await.unwrap();

    world.service.open_if_claimed(task.id).await.unwrap();

    assert_eq!(world.host.opened()[0].body, "Do it.\n\nCloses #12\n\n## Commits by step\n\n- **Add the port**: `d044a3b` feat: Add the port");
}

#[tokio::test]
async fn a_task_outside_the_flow_or_not_yet_claimed_opens_nothing() {
    let outside = world(false).await;
    let task = outside.claimed_task("report").await;
    let inside = world(true).await;
    let mut running = task::Model::new("running".into(), "Running".into(), inside.project_id, Instant::now());
    running.mark_review_state(TaskStepState::Running);
    running.clone().into_active_model().insert(&inside.ctx.db).await.unwrap();

    outside.service.open_if_claimed(task.id).await.unwrap();
    inside.service.open_if_claimed(running.id).await.unwrap();

    assert!(outside.git.pushed().is_empty() && outside.host.opened().is_empty());
    assert!(inside.git.pushed().is_empty() && inside.host.opened().is_empty());
    assert_eq!(outside.stored(&task).await, None);
}

impl World {
    async fn with_pull_request(&self, label: &str) -> task::Model {
        let task = self.claimed_task(label).await;
        self.service.open_if_claimed(task.id).await.unwrap();
        self.accept(&task).await;
        task
    }

    async fn accept(&self, task: &task::Model) {
        let mut accepted = task.clone();
        accepted.mark_review_state(TaskStepState::Done);
        accepted.into_active_model().reset_all().update(&self.ctx.db).await.unwrap();
    }
}

#[tokio::test]
async fn an_accepted_task_has_its_pull_request_merged_once_and_its_issue_closed() {
    let world = world(true).await;
    let task = world.with_pull_request("report").await;
    let now = Instant::now();
    let link = task_tracker_link::Model { task_id: task.id, issue_key: Some("12".into()), issue_url: None, sync_error: None, synced_fingerprint: None, created_at: now, updated_at: now };
    repo::task_tracker_link::save(&world.ctx.db, link).await.unwrap();

    let first = world.service.merge_accepted(task.id).await.unwrap();
    let second = world.service.merge_accepted(task.id).await.unwrap();

    assert_eq!((first, second), (PullRequestLanding::Merged, PullRequestLanding::AlreadyMerged));
    assert_eq!((world.host.merged(), world.host.closed_issues()), (vec![1], vec!["12".to_string()]));
    assert_eq!(world.host.deleted_branches(), vec!["rekall/report".to_string()]);
    assert!(world.stored(&task).await.unwrap().merged_at.is_some());
}

#[tokio::test]
async fn a_merge_the_host_refuses_keeps_the_reason_on_the_task_and_merges_nothing() {
    let world = world(true).await;
    let task = world.with_pull_request("report").await;
    world.host.merge_answers_with(PullRequestMerge::Refused("Required status check is failing".into()));

    let landing = world.service.merge_accepted(task.id).await.unwrap();

    assert_eq!(landing, PullRequestLanding::Refused("The pull request was not merged: Required status check is failing".into()));
    let stored = world.stored(&task).await.unwrap();
    assert_eq!((stored.merged_at, stored.failure.as_deref()), (None, Some("The pull request was not merged: Required status check is failing")));
}

#[tokio::test]
async fn a_pull_request_the_host_finds_conflicting_is_left_for_the_merge_session() {
    let world = world(true).await;
    let task = world.with_pull_request("report").await;
    world.host.merge_answers_with(PullRequestMerge::Conflicting);

    assert_eq!(world.service.merge_accepted(task.id).await.unwrap(), PullRequestLanding::Conflicting { base: "main".into() });
    world.host.merge_answers_with(PullRequestMerge::Merged);

    assert_eq!(world.service.merge_accepted(task.id).await.unwrap(), PullRequestLanding::Merged);
}

#[tokio::test]
async fn a_host_that_cannot_be_reached_is_an_error_to_retry_and_the_pull_request_stays_unmerged() {
    let world = world(true).await;
    let task = world.with_pull_request("report").await;
    world.host.fail_with(TrackerFailure::Failed { reason: "it answered HTTP 502".into() });

    assert!(world.service.merge_accepted(task.id).await.is_err());
    world.host.recover();

    assert_eq!(world.service.merge_accepted(task.id).await.unwrap(), PullRequestLanding::Merged);
}

#[tokio::test]
async fn a_project_outside_the_flow_or_a_task_that_never_opened_a_pull_request_has_nothing_to_merge_through_the_host() {
    let outside = world(false).await;
    let task = outside.claimed_task("report").await;
    let inside = world(true).await;
    let never_claimed = task::Model::new("idle".into(), "Idle".into(), inside.project_id, Instant::now());
    never_claimed.clone().into_active_model().insert(&inside.ctx.db).await.unwrap();

    assert_eq!(outside.service.merge_accepted(task.id).await.unwrap(), PullRequestLanding::NotInFlow);
    assert_eq!(inside.service.merge_accepted(never_claimed.id).await.unwrap(), PullRequestLanding::NothingToMerge);
}

#[tokio::test]
async fn a_task_whose_pull_request_never_opened_is_refused_with_the_reason_it_failed() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;
    world.git.refuse_push("rekall/report", "remote: Permission denied");
    world.service.open_if_claimed(task.id).await.unwrap();
    world.accept(&task).await;

    let landing = world.service.merge_accepted(task.id).await.unwrap();

    assert_eq!(landing, PullRequestLanding::Refused("The push of rekall/report was refused: remote: Permission denied".into()));
}

#[tokio::test]
async fn the_pictures_of_the_body_are_uploaded_and_shown_by_their_copies() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;
    let path = "acme/app/app-1/login-3f9a1c2b.png";
    world.pictures.put(&PicturePath::parse(path).unwrap(), b"picture");
    let mut described = task.clone().into_active_model();
    described.description = sea_orm::Set(Some(format!("![Login](/api/images/{path})")));
    described.update(&world.ctx.db).await.unwrap();

    world.service.open_if_claimed(task.id).await.unwrap();

    assert_eq!(world.tracker.uploaded(), [(None, path.to_string())]);
    assert_eq!(world.host.opened()[0].body, "![Login](https://github.com/uploads/login-3f9a1c2b.png)");
}

#[tokio::test]
async fn a_refused_picture_stores_the_reason_and_opens_nothing() {
    let world = world(true).await;
    let task = world.claimed_task("report").await;
    let path = "acme/app/app-1/login-3f9a1c2b.png";
    world.pictures.put(&PicturePath::parse(path).unwrap(), b"picture");
    let mut described = task.clone().into_active_model();
    described.description = sea_orm::Set(Some(format!("![Login](/api/images/{path})")));
    described.update(&world.ctx.db).await.unwrap();
    world.tracker.refuse_uploads(TrackerFailure::Failed { reason: "it answered HTTP 404".into() });

    world.service.open_if_claimed(task.id).await.unwrap();

    assert!(world.host.opened().is_empty());
    assert!(world.stored(&task).await.unwrap().failure.unwrap().contains("could not take the picture login-3f9a1c2b.png"));
}

impl World {
    /// An accepted task already set to done, with a pull request and a worktree folder of its own.
    async fn done_task_in(&self, folder: &std::path::Path) -> task::Model {
        let task = self.with_pull_request("report").await;
        let mut done = repo::task::require(&self.ctx.db, task.id).await.unwrap().into_active_model();
        done.status = sea_orm::Set(rekall_store::TaskStatus::Done);
        done.worktree_folder = sea_orm::Set(Some(folder.to_string_lossy().into_owned()));
        done.update(&self.ctx.db).await.unwrap()
    }
}

#[tokio::test]
async fn uncommitted_files_are_named_and_keep_the_host_out_of_it() {
    let world = world(true).await;
    let folder = tempfile::tempdir().unwrap();
    let task = world.done_task_in(folder.path()).await;
    world.git.leave_unsaved_files("rekall/report", &["notes.txt"]);

    let landing = world.service.merge_accepted(task.id).await.unwrap();

    assert_eq!(landing, PullRequestLanding::KeptWithChanges(vec!["notes.txt".into()]));
    assert_eq!(world.stored(&task).await.unwrap().failure.as_deref(), Some("The task worktree has 1 uncommitted file: notes.txt. The branch stays open until they are committed or removed."));
    assert!(world.host.merged().is_empty());
    assert_eq!(world.service.retry_candidates().await.unwrap(), [task.id]);
}

#[tokio::test]
async fn a_done_task_merges_once_its_worktree_is_clean_and_is_not_retried_after() {
    let world = world(true).await;
    let folder = tempfile::tempdir().unwrap();
    let task = world.done_task_in(folder.path()).await;
    world.git.leave_unsaved_files("rekall/report", &["notes.txt"]);
    world.service.merge_accepted(task.id).await.unwrap();
    world.git.commit_or_discard_files("rekall/report");

    let landing = world.service.merge_accepted(task.id).await.unwrap();

    assert_eq!(landing, PullRequestLanding::Merged);
    assert!(world.service.retry_candidates().await.unwrap().is_empty());
}

#[tokio::test]
async fn a_host_refusal_on_a_done_task_is_not_retried() {
    let world = world(true).await;
    let folder = tempfile::tempdir().unwrap();
    let task = world.done_task_in(folder.path()).await;
    world.git.leave_unsaved_files("rekall/report", &["notes.txt"]);
    world.service.merge_accepted(task.id).await.unwrap();
    world.git.commit_or_discard_files("rekall/report");
    world.host.merge_answers_with(PullRequestMerge::Refused("Required status check is failing".into()));

    world.service.merge_accepted(task.id).await.unwrap();

    assert!(world.service.retry_candidates().await.unwrap().is_empty());
    assert!(world.stored(&task).await.unwrap().failure.unwrap().contains("Required status check is failing"));
}

#[tokio::test]
async fn a_done_task_keeps_waiting_while_the_host_cannot_be_reached() {
    let world = world(true).await;
    let folder = tempfile::tempdir().unwrap();
    let task = world.done_task_in(folder.path()).await;
    world.git.leave_unsaved_files("rekall/report", &["notes.txt"]);
    world.service.merge_accepted(task.id).await.unwrap();
    world.git.commit_or_discard_files("rekall/report");
    world.host.fail_with(TrackerFailure::Failed { reason: "it answered HTTP 502".into() });

    assert!(world.service.merge_accepted(task.id).await.is_err());

    assert_eq!(world.service.retry_candidates().await.unwrap(), [task.id]);
}

#[tokio::test]
async fn a_refused_push_of_a_hand_commit_keeps_the_branch_open_with_the_reason() {
    let world = world(true).await;
    let task = world.with_pull_request("report").await;
    world.git.commit_by_hand("rekall/report");
    world.git.refuse_push("rekall/report", "remote: Permission denied");

    let landing = world.service.merge_accepted(task.id).await.unwrap();

    assert_eq!(landing, PullRequestLanding::Refused("The push of rekall/report was refused: remote: Permission denied".into()));
    assert!(world.host.merged().is_empty());
    world.git.accept_push("rekall/report");
    assert_eq!(world.service.merge_accepted(task.id).await.unwrap(), PullRequestLanding::Merged);
}

#[tokio::test]
async fn a_branch_with_nothing_to_send_is_merged_without_a_push() {
    let world = world(true).await;
    let task = world.with_pull_request("report").await;
    world.git.refuse_push("rekall/report", "! [rejected] non-fast-forward");

    assert_eq!(world.service.merge_accepted(task.id).await.unwrap(), PullRequestLanding::Merged);
}
