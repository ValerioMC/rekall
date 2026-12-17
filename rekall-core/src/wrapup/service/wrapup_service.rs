use std::path::Path;

use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::wrapup::{self, wrapup_version, MAX_CHARACTERS};
use rekall_store::{task, WrapupAuthor};
use rekall_store::repository as repo;
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::commit::{AutoCommitOutcome, AutoCommitService, GitRepositoryInspector};
use crate::preview::MockupReviewService;
use crate::review::TaskReviewService;
use crate::{in_read, in_write, load, text_rule, Ctx, Tx};

use crate::wrapup::{WrapupStreamEvent, WrapupVersionDetail, WrapupVersionView, WrapupView, Written};

#[derive(Clone)]
pub struct WrapupService {
    ctx: Ctx,
    review: TaskReviewService,
    repositories: GitRepositoryInspector,
    mockup_reviews: MockupReviewService,
}

impl WrapupService {
    pub fn new(ctx: Ctx, review: TaskReviewService, repositories: GitRepositoryInspector) -> Self {
        let mockup_reviews = MockupReviewService::new(ctx.clone());
        Self { ctx, review, repositories, mockup_reviews }
    }

    /// Newest first. Outlives the wrapup: deleting the wrapup keeps its versions.
    pub async fn versions(&self, task_id: Id) -> Result<Vec<WrapupVersionView>> {
        in_read!(&self.ctx, |tx| {
            load::task_or_unknown(tx.db(), task_id).await?;
            let versions = repo::wrapup_version::list_of_task_newest_first(tx.db(), task_id).await?;
            Ok::<_, RekallError>(versions.iter().map(WrapupVersionView::of).collect())
        })
    }

    pub async fn version(&self, task_id: Id, version_id: Id) -> Result<WrapupVersionDetail> {
        in_read!(&self.ctx, |tx| {
            let found = repo::wrapup_version::find_of_task(tx.db(), task_id, version_id).await?;
            let version = found.ok_or_else(|| RekallError::not_found_msg("This task has no such wrapup version"))?;
            Ok::<_, RekallError>(WrapupVersionDetail::of(&version))
        })
    }

    pub async fn find(&self, task_id: Id) -> Result<Option<WrapupView>> {
        in_read!(&self.ctx, |tx| self.find_in(&tx, task_id).await)
    }

    async fn find_in(&self, tx: &Tx, task_id: Id) -> Result<Option<WrapupView>> {
        match repo::wrapup::find_of_task(tx.db(), task_id).await? {
            Some(found) => Ok(Some(WrapupView::load(tx.db(), &found).await?)),
            None => Ok(None),
        }
    }

    pub async fn find_all(&self) -> Result<Vec<WrapupView>> {
        in_read!(&self.ctx, |tx| {
            let all = repo::wrapup::list_newest_first(tx.db()).await?;
            let mut views = Vec::with_capacity(all.len());
            for found in &all {
                views.push(WrapupView::load(tx.db(), found).await?);
            }
            Ok::<_, RekallError>(views)
        })
    }

    pub async fn find_by_anchor(&self, project_label: Option<&str>, task_label: &str) -> Result<Option<WrapupView>> {
        in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            self.find_in(&tx, task.id).await
        })
    }

    /// The MCP path: a task named by its anchors.
    pub async fn write_by_anchor(
        &self,
        project_label: Option<&str>,
        task_label: &str,
        body: Option<&str>,
        author: WrapupAuthor,
    ) -> Result<Written> {
        let folder = in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            project_folder_of(&tx, &task).await
        })?;
        let head = self.head_in(folder).await;
        in_write!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            self.write_in(&mut tx, task, body, author, head).await
        })
    }

    pub async fn write_claim_by_anchor(
        &self, project_label: Option<&str>, task_code: &str, body: &str, commit: &AutoCommitService, message: Option<&str>,
    ) -> Result<(Written, AutoCommitOutcome)> {
        let folder = in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_code).await?;
            project_folder_of(&tx, &task).await
        })?;
        let head = self.head_in(folder).await;
        in_write!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_code).await?;
            self.mockup_reviews.require_wrapup_claim_in(&tx, &task).await?;
            let written = self.write_in(&mut tx, task.clone(), Some(body), WrapupAuthor::Claude, head).await?;
            let outcome = commit.commit_wrapup_in(&mut tx, &task, message).await?;
            Ok((written, outcome))
        })
    }

    /// The console path: a task named by its id.
    pub async fn write(&self, task_id: Id, body: Option<&str>, author: WrapupAuthor) -> Result<Written> {
        let folder = in_read!(&self.ctx, |tx| {
            let task = load::task_or_unknown(tx.db(), task_id).await?;
            project_folder_of(&tx, &task).await
        })?;
        let head = self.head_in(folder).await;
        in_write!(&self.ctx, |tx| {
            let task = load::task_or_unknown(tx.db(), task_id).await?;
            self.write_in(&mut tx, task, body, author, head).await
        })
    }

    /// Called once the wrapup's auto-commit has run: a claim stays for a person when that commit
    /// failed. Says whether the task was accepted.
    pub async fn accept_claim_after_commit(&self, task_id: Id, commit: &AutoCommitOutcome) -> Result<bool> {
        if commit.has_failed() {
            return Ok(false);
        }
        self.review.accept_claim_automatically(task_id).await
    }

    async fn head_in(&self, folder: Option<String>) -> Option<String> {
        let folder = folder.filter(|folder| !jstr::is_blank(folder))?;
        self.repositories.head(Path::new(jstr::strip(&folder))).await
    }

    async fn write_in(
        &self,
        tx: &mut Tx,
        task: task::Model,
        body: Option<&str>,
        author: WrapupAuthor,
        head: Option<String>,
    ) -> Result<Written> {
        let text = validated(body)?;
        let project = load::project_of(tx.db(), &task).await?;
        let (current, replaced, text_changed) = match repo::wrapup::find_of_task(tx.db(), task.id).await? {
            None => (self.create(tx, task.id, text, author).await?, None, true),
            Some(before) => {
                let previous = before.written_by;
                let earlier_text = before.body_markdown.clone();
                let after = self.replace(tx, before, text, author).await?;
                let changed = after.body_markdown != earlier_text;
                (after, Some(previous), changed)
            }
        };
        if text_changed {
            self.keep_version(tx, &current, head).await?;
        }
        let written = Written { wrapup: WrapupView::of(&current, &task, &project), created: replaced.is_none(), replaced };
        // A Claude-authored wrapup advances a stepless task's review line to CLAIMED; a
        // hand-written one does not.
        if author == WrapupAuthor::Claude {
            self.review.claimed_by_wrapup_in(tx, task.id).await?;
        }
        tx.publish(WrapupStreamEvent {
            task_id: task.id,
            wrapup: Some(written.wrapup.clone()),
            deleted: false,
        });
        Ok(written)
    }

    async fn create(&self, tx: &mut Tx, task_id: Id, text: String, author: WrapupAuthor) -> Result<wrapup::Model> {
        let now = self.ctx.now();
        let created = wrapup::Model { id: Id::random(), task_id, body_markdown: text, written_by: author, created_at: now, updated_at: now };
        created.validate()?;
        created.clone().into_active_model().insert(tx.db()).await?;
        Ok(created)
    }

    async fn replace(&self, tx: &mut Tx, before: wrapup::Model, text: String, author: WrapupAuthor) -> Result<wrapup::Model> {
        let mut after = before.clone();
        after.body_markdown = text;
        after.written_by = author;
        repo::update_if_changed(tx.db(), &before, after, self.ctx.now()).await
    }

    async fn keep_version(&self, tx: &mut Tx, current: &wrapup::Model, head: Option<String>) -> Result<()> {
        let version = wrapup_version::Model {
            id: Id::random(),
            task_id: current.task_id,
            number: 0,
            body_markdown: current.body_markdown.clone(),
            written_by: current.written_by,
            written_at: self.ctx.now(),
            commit_hash: head,
        };
        repo::wrapup_version::append(tx.db(), version).await?;
        Ok(())
    }

    pub async fn delete(&self, task_id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            if let Some(found) = repo::wrapup::find_of_task(tx.db(), task_id).await? {
                wrapup::Entity::delete_by_id(found.id).exec(tx.db()).await?;
                tx.publish(WrapupStreamEvent { task_id, wrapup: None, deleted: true });
            }
            Ok::<_, RekallError>(())
        })
    }
}

async fn project_folder_of(tx: &Tx, task: &task::Model) -> Result<Option<String>> {
    let project = load::project_of(tx.db(), task).await?;
    Ok(task.work_folder(&project).map(str::to_string))
}

fn validated(body: Option<&str>) -> Result<String> {
    let body = text_rule::present(body).ok_or_else(|| {
        RekallError::illegal("A wrapup needs a body. To remove one, delete it rather than blanking it.")
    })?;
    text_rule::within(body, MAX_CHARACTERS, |length| {
        format!(
            "A wrapup is capped at {MAX_CHARACTERS} characters and this one is {length}. It describes the state of the \
             implementation, not how it got there; if it does not fit, it is recording the process. Move the detail \
             into a note."
        )
    })
}
