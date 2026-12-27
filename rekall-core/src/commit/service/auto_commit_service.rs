use std::path::{Path, PathBuf};

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::{task, task_step, TaskStepState};
use rekall_store::repository as repo;
use tracing::{info, warn};

use crate::commit::git::{display_path, GitCommitter, GitRepositoryInspector};
use crate::commit::{PendingChange, StepClaim};
use crate::flow::{FlowMove, FlowService};
use crate::commit::model::own_changes::OwnChanges;
use crate::commit::model::session_changes::SessionChanges;
use crate::commit::{CommitMessageGenerator, Subject};
use crate::commit::CommitReferenceService;
use crate::{in_write, load, Ctx, Tx};

use crate::commit::AutoCommitOutcome;

#[derive(Clone)]
pub struct AutoCommitService {
    ctx: Ctx,
    inspector: GitRepositoryInspector,
    committer: GitCommitter,
    references: CommitReferenceService,
}

impl AutoCommitService {
    pub fn new(ctx: Ctx, references: CommitReferenceService) -> Self {
        Self { ctx, inspector: GitRepositoryInspector, committer: GitCommitter, references }
    }

    pub async fn claim_step(&self, flow: &FlowService, claim: StepClaim<'_>) -> Result<(FlowMove, AutoCommitOutcome)> {
        in_write!(&self.ctx, |tx| {
            let moved = flow.transition_in(&mut tx, claim.project_label, claim.task_code, Some(claim.step), TaskStepState::Claimed, claim.outcome, claim.report).await?;
            let task = repo::task::require(tx.db(), moved.step.task_id).await?;
            let step = repo::task_step::require(tx.db(), moved.step.id).await?;
            let commit = self.commit_claim_in(&mut tx, &task, Some(&step), claim.message).await?;
            Ok((moved, commit))
        })
    }

    pub(crate) async fn commit_wrapup_in(&self, tx: &mut Tx, task: &task::Model, message: Option<&str>) -> Result<AutoCommitOutcome> {
        if !load::review_active(tx.db(), task.id).await? {
            return Ok(AutoCommitOutcome::not_applicable());
        }
        self.commit_claim_in(tx, task, None, message).await
    }

    async fn commit_claim_in(
        &self, tx: &mut Tx, task: &task::Model, step: Option<&task_step::Model>, message: Option<&str>,
    ) -> Result<AutoCommitOutcome> {
        let project = load::project_of(tx.db(), task).await?;
        let publishes = project.pull_request_flow && !task.quick;
        if publishes && project.auto_commit && task.worktree_folder.is_none() {
            return Err(RekallError::conflict("Open the task in its worktree before claiming it on the pull request flow."));
        }
        let commit = self.commit(tx, task, step, message).await?;
        if publishes {
            if commit.has_failed() {
                return Err(RekallError::conflict(format!("Auto-commit refused the claim. {}", commit.detail.as_deref().unwrap_or_default())));
            }
            repo::task_pull_request::stage_delivery(tx.db(), task.id, self.ctx.now()).await?;
        }
        Ok(commit)
    }

    /// `session_message` is the commit message the claiming session wrote, subject line first,
    /// or `None` to have one derived from the step.
    pub async fn after_step_claim(&self, task_id: Id, step_id: Id, session_message: Option<&str>) -> Result<AutoCommitOutcome> {
        in_write!(&self.ctx, |tx| {
            let task = repo::task::find_by_id(tx.db(), task_id).await?;
            let step = repo::task_step::find_by_id(tx.db(), step_id).await?;
            let (Some(task), Some(step)) = (task, step) else {
                return Ok(AutoCommitOutcome::not_applicable());
            };
            self.commit(&mut tx, &task, Some(&step), session_message).await
        })
    }

    /// `session_message` is the commit message the session wrote with the wrapup, or `None` to
    /// have one derived from the wrapup itself.
    pub async fn after_wrapup(&self, task_id: Id, session_message: Option<&str>) -> Result<AutoCommitOutcome> {
        in_write!(&self.ctx, |tx| {
            let Some(task) = repo::task::find_by_id(tx.db(), task_id).await? else {
                return Ok(AutoCommitOutcome::not_applicable());
            };
            if !load::review_active(tx.db(), task_id).await? {
                return Ok(AutoCommitOutcome::not_applicable());
            }
            self.commit(&mut tx, &task, None, session_message).await
        })
    }

    async fn commit(
        &self,
        tx: &mut Tx,
        task: &task::Model,
        step: Option<&task_step::Model>,
        session_message: Option<&str>,
    ) -> Result<AutoCommitOutcome> {
        let project = load::project_of(tx.db(), task).await?;
        if !project.auto_commit {
            return Ok(AutoCommitOutcome::not_applicable());
        }
        let folder = match self.committable_folder(task.work_folder(&project)).await {
            Ok(folder) => folder,
            Err(refusal) => return Ok(refusal),
        };
        let attempt = self.commit_pending(tx, task, step, session_message, &folder).await;
        match attempt {
            Err(RekallError::IllegalArgument(reason)) => {
                warn!(%reason, folder = %display_path(&folder), task = %task.label, "Auto-commit refused");
                Ok(AutoCommitOutcome::failed(reason))
            }
            other => other,
        }
    }

    /// The repository folder git can commit in, or the failed outcome saying why there is none.
    async fn committable_folder(&self, work_folder: Option<&str>) -> std::result::Result<PathBuf, AutoCommitOutcome> {
        let status = self.inspector.inspect(work_folder).await;
        if !status.repository {
            return Err(AutoCommitOutcome::failed(format!(
                "this task's folder ({}) is not a git repository.",
                work_folder.unwrap_or("none set")
            )));
        }
        let status_folder = status.folder.unwrap_or_default();
        if status.user_email.is_none() {
            return Err(AutoCommitOutcome::failed(format!(
                "git has no user.email in {status_folder}; set it with `git config --global user.email`."
            )));
        }
        Ok(PathBuf::from(status_folder))
    }

    pub(in crate::commit) async fn own_changes(
        &self,
        tx: &Tx,
        task: &task::Model,
        step: Option<&task_step::Model>,
    ) -> Result<Option<OwnChanges>> {
        let project = load::project_of(tx.db(), task).await?;
        if !project.auto_commit {
            return Ok(None);
        }
        let Ok(folder) = self.committable_folder(task.work_folder(&project)).await else {
            return Ok(None);
        };
        match self.own_changes_in(tx, task, step, &folder).await {
            Err(RekallError::IllegalArgument(reason)) => {
                warn!(%reason, folder = %display_path(&folder), task = %task.label, "Could not read what a claim would commit");
                Ok(None)
            }
            other => other.map(Some),
        }
    }

    async fn own_changes_in(&self, tx: &Tx, task: &task::Model, step: Option<&task_step::Model>, folder: &Path) -> Result<OwnChanges> {
        let pending = self.committer.pending_changes(folder).await?;
        let changes = self.sort_changes(tx, task, step, folder, pending).await?.own;
        let root = self.committer.work_tree_root(folder).await?;
        Ok(OwnChanges { root, changes })
    }

    async fn commit_pending(
        &self,
        tx: &mut Tx,
        task: &task::Model,
        step: Option<&task_step::Model>,
        session_message: Option<&str>,
        folder: &Path,
    ) -> Result<AutoCommitOutcome> {
        let shown = display_path(folder);
        let pending = self.committer.pending_changes(folder).await?;
        if pending.is_empty() {
            return Ok(AutoCommitOutcome::skipped(format!("nothing to commit in {shown}, so nothing was logged.")));
        }
        let changes = self.sort_changes(tx, task, step, folder, pending).await?;
        let left_out: Vec<String> = changes.left_out.iter().map(|change| change.path.clone()).collect();
        if changes.own.is_empty() {
            return Ok(AutoCommitOutcome::skipped("nothing of this work to commit, so nothing was logged.".to_string())
                .leaving_out(left_out));
        }
        let subject = self.subject_of(tx, task, step).await?;
        let message = CommitMessageGenerator::generate(&subject, &changes.own, session_message);
        let hash = self.committer.commit_paths(folder, &changes.own, &message).await?;
        info!(%hash, folder = %shown, task = %task.label, step = step.map(|s| s.title.as_str()).unwrap_or("-"), "Auto-committed");
        let logged = self.references.record_commit_in(tx, task.id, step.map(|s| s.id), Some(&hash), None).await?;
        let outcome = AutoCommitOutcome::committed(logged).leaving_out(left_out);
        Ok(if changes.snapshot_missing { outcome.without_snapshot() } else { outcome })
    }

    async fn snapshot_files(
        &self,
        tx: &Tx,
        task: &task::Model,
        step: Option<&task_step::Model>,
    ) -> Result<Option<Vec<(String, Option<String>)>>> {
        let Some(snapshot) = repo::step_snapshot::find(tx.db(), task.id, step.map(|s| s.id)).await? else {
            return Ok(None);
        };
        let files = repo::step_snapshot::files_of(tx.db(), snapshot.id).await?;
        Ok(Some(files.into_iter().map(|file| (file.path, file.content_hash)).collect()))
    }

    async fn sort_changes(
        &self,
        tx: &Tx,
        task: &task::Model,
        step: Option<&task_step::Model>,
        folder: &Path,
        pending: Vec<PendingChange>,
    ) -> Result<SessionChanges> {
        if task.own_worktree().is_some() {
            return Ok(SessionChanges::everything(pending));
        }
        let Some(snapshot) = self.snapshot_files(tx, task, step).await? else {
            return Ok(SessionChanges::without_snapshot(pending));
        };
        let hashes = self.committer.content_hashes_of(folder, &pending).await?;
        Ok(SessionChanges::split(pending, hashes, &snapshot))
    }

    async fn subject_of(&self, tx: &Tx, task: &task::Model, step: Option<&task_step::Model>) -> Result<Subject> {
        let anchor = task.anchor();
        Ok(match step {
            None => Subject {
                title: task.title.clone(),
                anchor,
                step_number: None,
                description: load::wrapup_of(tx.db(), task.id).await?.map(|w| w.body_markdown),
            },
            Some(step) => Subject {
                title: step.title.clone(),
                anchor,
                step_number: Some(step.position + 1),
                description: step.body_markdown.clone(),
            },
        })
    }
}
