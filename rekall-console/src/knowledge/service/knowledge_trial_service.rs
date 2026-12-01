//! What a person does with a restructure after applying it: keep what reads well, put back what
//! does not, all of it or one change at a time, and apply a change again. A revert keeps the text
//! it replaces as a version, so nothing is lost.

use rekall_core::knowledge::rule::version_rules;
use rekall_core::knowledge::{KnowledgeChangeView, KnowledgeStreamEvent, Replacement};
use rekall_core::{in_write, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{knowledge_change, project, KnowledgeChangeStatus};

use crate::knowledge::rule::apply_order;
use crate::knowledge::rule::standing_rules;
use crate::knowledge::rule::trial_rules::{self, RecordStep, Reversal, ReversalOutcome, REVERTED};
use crate::knowledge::support::change_applier::ChangeApplier;
use crate::knowledge::{KnowledgeChangeService, KnowledgeVersionService, KnowledgeWriters};

#[derive(Clone)]
pub struct KnowledgeTrialService {
    ctx: Ctx,
    changes: KnowledgeChangeService,
    versions: KnowledgeVersionService,
    applier: ChangeApplier,
    writers: KnowledgeWriters,
}

impl KnowledgeTrialService {
    pub fn new(ctx: Ctx, changes: KnowledgeChangeService, writers: KnowledgeWriters) -> Self {
        Self {
            versions: KnowledgeVersionService::new(ctx.clone(), writers.clone()),
            applier: ChangeApplier::new(ctx.clone(), writers.clone()),
            ctx,
            changes,
            writers,
        }
    }

    pub async fn keep(&self, change_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let change = repo::knowledge_change::require(tx.db(), change_id).await?;
            let kept = self.keep_in(&tx, vec![change]).await?;
            tx.publish(KnowledgeStreamEvent { project_id: kept[0].project_id });
            Ok::<_, RekallError>(kept)
        })
    }

    pub async fn keep_run(&self, run_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let on_trial = self.of_run_in(&tx, run_id, KnowledgeChangeStatus::OnTrial).await?;
            let kept = self.keep_in(&tx, on_trial).await?;
            tx.publish(KnowledgeStreamEvent { project_id: kept[0].project_id });
            Ok::<_, RekallError>(kept)
        })
    }

    /// The change, and the later changes of its run on the same record that cannot stay without it.
    pub async fn revert(&self, change_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let change = repo::knowledge_change::require(tx.db(), change_id).await?;
            let reverted = self.revert_in(&mut tx, &change).await?;
            tx.publish(KnowledgeStreamEvent { project_id: change.project_id });
            Ok::<_, RekallError>(reverted)
        })
    }

    pub async fn revert_run(&self, run_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let mut project_id = None;
            let mut reverted = Vec::new();
            while let Some(next) = self.latest_applied_in(&tx, run_id).await? {
                project_id = Some(next.project_id);
                reverted.extend(self.revert_in(&mut tx, &next).await?);
            }
            let project_id = project_id.ok_or_else(|| nothing_applied(run_id))?;
            tx.publish(KnowledgeStreamEvent { project_id });
            Ok::<_, RekallError>(reverted)
        })
    }

    pub async fn reapply(&self, change_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let change = repo::knowledge_change::require(tx.db(), change_id).await?;
            let applied = self.reapply_in(&mut tx, vec![change]).await?;
            tx.publish(KnowledgeStreamEvent { project_id: applied[0].project_id });
            Ok::<_, RekallError>(applied)
        })
    }

    pub async fn reapply_run(&self, run_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let reverted = self.of_run_in(&tx, run_id, KnowledgeChangeStatus::Reverted).await?;
            let applied = self.reapply_in(&mut tx, reverted).await?;
            tx.publish(KnowledgeStreamEvent { project_id: applied[0].project_id });
            Ok::<_, RekallError>(applied)
        })
    }

    async fn keep_in(&self, tx: &Tx, changes: Vec<knowledge_change::Model>) -> Result<Vec<KnowledgeChangeView>> {
        let now = self.ctx.now();
        let mut kept = Vec::with_capacity(changes.len());
        for change in changes {
            require_status(&change, KnowledgeChangeStatus::OnTrial, "kept")?;
            let marked = knowledge_change::Model { kept_at: Some(now), ..change.clone() };
            kept.push(KnowledgeChangeView::of(&repo::update_if_changed(tx.db(), &change, marked, now).await?));
        }
        Ok(kept)
    }

    async fn revert_in(&self, tx: &mut Tx, change: &knowledge_change::Model) -> Result<Vec<KnowledgeChangeView>> {
        require_live(change)?;
        let project = repo::project::require(tx.db(), change.project_id).await?;
        let run = self.run_of_in(tx, change).await?;
        match trial_rules::reversal(tx.db(), &project, change, &run).await? {
            ReversalOutcome::Refused(why) => Err(RekallError::conflict(format!("'{}' cannot be reverted: {why}", KnowledgeChangeView::of(change).title))),
            ReversalOutcome::Ready(reversal) => self.write_reversal_in(tx, reversal).await,
        }
    }

    async fn write_reversal_in(&self, tx: &mut Tx, reversal: Reversal) -> Result<Vec<KnowledgeChangeView>> {
        for step in reversal.steps {
            match step {
                RecordStep::Restore { version_id } => {
                    self.versions.restore_in(tx, version_id, REVERTED).await?;
                }
                RecordStep::DeletePage { page_id } => self.delete_page_in(tx, page_id).await?,
                RecordStep::DeleteComponent { component_id } => self.delete_component_in(tx, component_id).await?,
            }
        }
        let now = self.ctx.now();
        let mut reverted = Vec::with_capacity(reversal.changes.len());
        for change in reversal.changes {
            let marked = knowledge_change::Model { reverted_at: Some(now), ..change.clone() };
            reverted.push(KnowledgeChangeView::of(&repo::update_if_changed(tx.db(), &change, marked, now).await?));
        }
        Ok(reverted)
    }

    async fn delete_page_in(&self, tx: &mut Tx, page_id: Id) -> Result<()> {
        let page = repo::project_section::require(tx.db(), page_id).await?;
        self.keep_in_versions(tx, page.project_id, page_id, version_rules::page(tx.db(), page_id).await?).await?;
        self.writers.pages.delete_in(tx, page_id).await?;
        self.writers.contexts.delete_if_empty_in(tx, page.context_id).await
    }

    async fn delete_component_in(&self, tx: &mut Tx, component_id: Id) -> Result<()> {
        let component = repo::project_component::require(tx.db(), component_id).await?;
        self.keep_in_versions(tx, component.project_id, component_id, version_rules::component(&component)).await?;
        self.writers.components.delete_in(tx, component_id).await
    }

    async fn keep_in_versions(&self, tx: &Tx, project_id: Id, record_id: Id, state: rekall_store::VersionSnapshot) -> Result<()> {
        let replacement = Replacement { project_id, record_id, why: REVERTED, sources: Vec::new(), change_id: None };
        version_rules::keep(tx.db(), replacement, state, self.ctx.now()).await
    }

    /// Applies each reverted change again, in the order a batch is applied.
    async fn reapply_in(&self, tx: &mut Tx, mut changes: Vec<knowledge_change::Model>) -> Result<Vec<KnowledgeChangeView>> {
        changes.sort_by_key(apply_order::rank);
        let mut applied = Vec::with_capacity(changes.len());
        for change in &changes {
            require_status(change, KnowledgeChangeStatus::Reverted, "applied again")?;
            let project = repo::project::require(tx.db(), change.project_id).await?;
            let history = self.changes.history_in(tx, project.id).await?;
            self.require_standing(tx, &project, change, &history).await?;
            self.applier.apply_in(tx, &project, change).await.map_err(|failure| refused(change, failure))?;
            let now = self.ctx.now();
            let marked = knowledge_change::Model { reverted_at: None, kept_at: None, ..change.clone() };
            applied.push(KnowledgeChangeView::of(&repo::update_if_changed(tx.db(), change, marked, now).await?));
        }
        Ok(applied)
    }

    async fn require_standing(&self, tx: &Tx, project: &project::Model, change: &knowledge_change::Model, history: &[knowledge_change::Model]) -> Result<()> {
        if standing_rules::standing(tx.db(), project, change, history).await?.stale {
            return Err(RekallError::conflict(format!(
                "'{}' cannot be applied again: its record is not as it was before the restructure. Apply the changes before it first.",
                KnowledgeChangeView::of(change).title
            )));
        }
        Ok(())
    }

    async fn of_run_in(&self, tx: &Tx, run_id: Id, status: KnowledgeChangeStatus) -> Result<Vec<knowledge_change::Model>> {
        let run = repo::knowledge_change::list_of_run(tx.db(), run_id).await?;
        let of_status: Vec<_> = run.into_iter().filter(|change| change.status() == status).collect();
        if of_status.is_empty() {
            return Err(RekallError::conflict("Nothing of this restructure is in that state."));
        }
        Ok(of_status)
    }

    async fn run_of_in(&self, tx: &Tx, change: &knowledge_change::Model) -> Result<Vec<knowledge_change::Model>> {
        match change.run_id {
            Some(run_id) => repo::knowledge_change::list_of_run(tx.db(), run_id).await,
            None => Err(RekallError::conflict("Only a change of a restructure can be reverted.")),
        }
    }

    /// The run's applied change that was applied last, which goes back first.
    async fn latest_applied_in(&self, tx: &Tx, run_id: Id) -> Result<Option<knowledge_change::Model>> {
        let run = repo::knowledge_change::list_of_run(tx.db(), run_id).await?;
        Ok(run.into_iter().filter(trial_rules::is_live).max_by_key(apply_order::rank))
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/service/knowledge_trial_service_tests.rs"]
mod tests;

fn require_status(change: &knowledge_change::Model, expected: KnowledgeChangeStatus, done: &str) -> Result<()> {
    if change.status() == expected {
        return Ok(());
    }
    Err(RekallError::conflict(format!("'{}' cannot be {done}: it is not {}.", KnowledgeChangeView::of(change).title, describe(expected))))
}

fn describe(status: KnowledgeChangeStatus) -> &'static str {
    match status {
        KnowledgeChangeStatus::OnTrial => "on trial",
        KnowledgeChangeStatus::Reverted => "reverted",
        _ => "applied",
    }
}

fn require_live(change: &knowledge_change::Model) -> Result<()> {
    if trial_rules::is_live(change) {
        return Ok(());
    }
    Err(RekallError::conflict(format!("'{}' is not applied, so there is nothing to revert.", KnowledgeChangeView::of(change).title)))
}

fn nothing_applied(run_id: Id) -> RekallError {
    RekallError::conflict(format!("Nothing of restructure {run_id} is applied."))
}

fn refused(change: &knowledge_change::Model, failure: RekallError) -> RekallError {
    match failure {
        RekallError::IllegalArgument(message) | RekallError::Conflict(message) => {
            RekallError::conflict(format!("'{}' could not be applied again: {message} Nothing was changed.", KnowledgeChangeView::of(change).title))
        }
        other => other,
    }
}
