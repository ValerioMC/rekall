use std::collections::HashSet;
use std::path::Path;

use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{task, task_step, TaskStepState};

use crate::commit::model::changed_file::ChangedFile;
use crate::commit::rule::unloaded_principles::{refusal, steps_loading_for, unloaded_sets};
use crate::commit::{AutoCommitService, PendingChange};
use crate::principle::{followed_sets, ProjectPrincipleService};
use crate::step::{StepFlowRows, StepSetNames};
use crate::{in_read, load, Ctx, Tx};

const TEXT_BYTES_MAX: u64 = 1 << 20;

#[derive(Clone)]
pub struct PrincipleClaimService {
    ctx: Ctx,
    auto_commit: AutoCommitService,
    principles: ProjectPrincipleService,
}

impl PrincipleClaimService {
    pub fn new(ctx: Ctx, auto_commit: AutoCommitService) -> Self {
        let principles = ProjectPrincipleService::new(ctx.clone());
        Self { ctx, auto_commit, principles }
    }

    pub async fn require_loaded_for_step(&self, project_label: Option<&str>, task_label: &str, step_ref: &str) -> Result<()> {
        in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            let step = load::resolve_step(tx.db(), task.id, Some(step_ref)).await?;
            if matches!(step.state, TaskStepState::Draft | TaskStepState::Done) {
                return Ok(());
            }
            self.require_loaded_in(&tx, &task, Some(&step)).await
        })
    }

    pub async fn require_loaded_for_wrapup(&self, project_label: Option<&str>, task_label: &str) -> Result<()> {
        in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            if !load::review_active(tx.db(), task.id).await? {
                return Ok(());
            }
            self.require_loaded_in(&tx, &task, None).await
        })
    }

    async fn require_loaded_in(&self, tx: &Tx, task: &task::Model, step: Option<&task_step::Model>) -> Result<()> {
        let followed = followed_sets(&self.principles.of_project_in(tx, task.project_id).await?);
        if followed.is_empty() {
            return Ok(());
        }
        let Some(own) = self.auto_commit.own_changes(tx, task, step).await? else {
            return Ok(());
        };
        let named = self.named_for_claim(tx, task.id, step.map(|step| step.id)).await?;
        let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
        let files = read_all(&own.root, &own.changes).await;
        let unloaded = unloaded_sets(&followed, &sets, &named, &files);
        if unloaded.is_empty() {
            return Ok(());
        }
        Err(refusal(&unloaded, &task.anchor(), step))
    }

    async fn named_for_claim(&self, tx: &Tx, task_id: Id, step_id: Option<Id>) -> Result<HashSet<Id>> {
        let names = StepSetNames::of_task(tx.db(), task_id).await?;
        let Some(step_id) = step_id else {
            return Ok(names.named_for(None));
        };
        let steps = load::steps_of(tx.db(), task_id).await?;
        let is_flow = !StepFlowRows::of_task(tx.db(), task_id).await?.links.is_empty();
        let loading = steps_loading_for(&steps, step_id, is_flow);
        Ok(loading.into_iter().flat_map(|step_id| names.named_for(Some(step_id))).collect())
    }
}

async fn read_all(root: &Path, changes: &[PendingChange]) -> Vec<ChangedFile> {
    let mut files = Vec::with_capacity(changes.len());
    for change in changes {
        let text = text_of(&root.join(&change.path)).await;
        files.push(ChangedFile { path: change.path.clone(), text });
    }
    files
}

async fn text_of(file: &Path) -> Option<String> {
    let found = tokio::fs::symlink_metadata(file).await.ok()?;
    if !found.is_file() || found.len() > TEXT_BYTES_MAX {
        return None;
    }
    let bytes = tokio::fs::read(file).await.ok()?;
    String::from_utf8(bytes).ok().filter(|text| !text.contains('\0'))
}

#[cfg(test)]
#[path = "../../../tests/unit/commit/service/principle_claim_service_tests.rs"]
mod tests;
