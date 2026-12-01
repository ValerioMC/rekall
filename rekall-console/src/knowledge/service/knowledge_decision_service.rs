//! A person's decision on proposed changes: accepting writes them into the knowledge base, rejecting
//! records that nothing changes. A batch is applied whole or not at all.

use rekall_core::knowledge::{KnowledgeChangeView, KnowledgeStreamEvent};
use rekall_core::{in_write, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{knowledge_change, project, KnowledgeChangeState};

use crate::knowledge::rule::apply_order;
use crate::knowledge::rule::standing_rules::{self, Standing};
use crate::knowledge::support::change_applier::ChangeApplier;
use crate::knowledge::{ChangeBlocker, KnowledgeChangeService, KnowledgeWriters};

#[derive(Clone)]
pub struct KnowledgeDecisionService {
    ctx: Ctx,
    changes: KnowledgeChangeService,
    applier: ChangeApplier,
}

impl KnowledgeDecisionService {
    pub fn new(ctx: Ctx, changes: KnowledgeChangeService, writers: KnowledgeWriters) -> Self {
        Self { applier: ChangeApplier::new(ctx.clone(), writers), ctx, changes }
    }

    pub async fn accept(&self, change_id: Id) -> Result<KnowledgeChangeView> {
        in_write!(&self.ctx, |tx| {
            let change = self.changes.require_pending_in(&tx, change_id).await?;
            let project = self.changes.project_in(&tx, change.project_id).await?;
            let history = self.changes.history_in(&tx, project.id).await?;
            let standing = standing_rules::standing(tx.db(), &project, &change, &history).await?;
            require_applicable(standing)?;
            let accepted = self.apply_in(&mut tx, &project, &change).await?;
            tx.publish(KnowledgeStreamEvent { project_id: project.id });
            Ok::<_, RekallError>(accepted)
        })
    }

    /// Every waiting change of the project, or none when any of them cannot be applied.
    pub async fn accept_all(&self, project_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let project = self.changes.project_in(&tx, project_id).await?;
            let waiting = self.changes.pending_in(&tx, project_id).await?;
            let accepted = self.accept_batch_in(&mut tx, &project, waiting).await?;
            tx.publish(KnowledgeStreamEvent { project_id });
            Ok::<_, RekallError>(accepted)
        })
    }

    /// Every waiting change of one restructure, which then waits on trial for a person to keep or revert it.
    pub async fn accept_run(&self, run_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let waiting = self.waiting_of_run_in(&tx, run_id).await?;
            let project = self.changes.project_in(&tx, waiting[0].project_id).await?;
            let accepted = self.accept_batch_in(&mut tx, &project, waiting).await?;
            tx.publish(KnowledgeStreamEvent { project_id: project.id });
            Ok::<_, RekallError>(accepted)
        })
    }

    pub async fn reject_run(&self, run_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            let waiting = self.waiting_of_run_in(&tx, run_id).await?;
            let mut rejected = Vec::with_capacity(waiting.len());
            for change in &waiting {
                rejected.push(self.changes.settle_in(&tx, change, KnowledgeChangeState::Rejected).await?);
            }
            tx.publish(KnowledgeStreamEvent { project_id: waiting[0].project_id });
            Ok::<_, RekallError>(rejected)
        })
    }

    pub async fn reject(&self, change_id: Id) -> Result<KnowledgeChangeView> {
        in_write!(&self.ctx, |tx| {
            let change = self.changes.require_pending_in(&tx, change_id).await?;
            let rejected = self.changes.settle_in(&tx, &change, KnowledgeChangeState::Rejected).await?;
            tx.publish(KnowledgeStreamEvent { project_id: change.project_id });
            Ok::<_, RekallError>(rejected)
        })
    }

    pub async fn reject_all(&self, project_id: Id) -> Result<Vec<KnowledgeChangeView>> {
        in_write!(&self.ctx, |tx| {
            self.changes.project_in(&tx, project_id).await?;
            let waiting = self.changes.pending_in(&tx, project_id).await?;
            let mut rejected = Vec::with_capacity(waiting.len());
            for change in &waiting {
                rejected.push(self.changes.settle_in(&tx, change, KnowledgeChangeState::Rejected).await?);
            }
            tx.publish(KnowledgeStreamEvent { project_id });
            Ok::<_, RekallError>(rejected)
        })
    }

    async fn accept_batch_in(&self, tx: &mut Tx, project: &project::Model, mut waiting: Vec<knowledge_change::Model>) -> Result<Vec<KnowledgeChangeView>> {
        self.require_all_applicable(tx, project, &waiting).await?;
        waiting.sort_by_key(apply_order::rank);
        let mut accepted = Vec::with_capacity(waiting.len());
        for change in &waiting {
            accepted.push(self.apply_in(tx, project, change).await?);
        }
        Ok(accepted)
    }

    async fn waiting_of_run_in(&self, tx: &Tx, run_id: Id) -> Result<Vec<knowledge_change::Model>> {
        let run = repo::knowledge_change::list_of_run(tx.db(), run_id).await?;
        let waiting: Vec<_> = run.into_iter().filter(|change| change.state == KnowledgeChangeState::Pending).collect();
        if waiting.is_empty() {
            return Err(RekallError::conflict("Nothing of this restructure is waiting."));
        }
        Ok(waiting)
    }

    async fn apply_in(&self, tx: &mut Tx, project: &project::Model, change: &knowledge_change::Model) -> Result<KnowledgeChangeView> {
        let applied = self.applier.apply_in(tx, project, change).await;
        applied.map_err(|failure| refused(change, failure))?;
        self.changes.settle_in(tx, change, KnowledgeChangeState::Accepted).await
    }

    async fn require_all_applicable(&self, tx: &Tx, project: &project::Model, waiting: &[knowledge_change::Model]) -> Result<()> {
        let history = self.changes.history_in(tx, project.id).await?;
        let mut stuck = Vec::new();
        for change in waiting {
            let standing = standing_rules::standing(tx.db(), project, change, &history).await?;
            let why = match standing {
                Standing { stale: true, .. } => "out of date",
                Standing { blocker: Some(ChangeBlocker::PageRejected { .. }), .. } => "its page was rejected",
                _ => continue,
            };
            stuck.push(format!("{} ({why})", KnowledgeChangeView::of(change).title));
        }
        if stuck.is_empty() {
            return Ok(());
        }
        Err(RekallError::conflict(format!(
            "Nothing was accepted. These cannot be applied: {}. Reject them, then accept all.",
            stuck.join(", ")
        )))
    }
}

fn require_applicable(standing: Standing) -> Result<()> {
    let message = match standing {
        Standing { stale: true, .. } => {
            "This change is out of date: its record is not as it was when proposed. Reject it, or have it proposed again.".to_string()
        }
        Standing { blocker: Some(ChangeBlocker::PageWaiting { page, .. }), .. } => {
            format!("Accept the new page '{page}' first: this entry goes on it.")
        }
        Standing { blocker: Some(ChangeBlocker::PageRejected { page }), .. } => {
            format!("The new page '{page}' was rejected, so this entry has no page. Reject it.")
        }
        _ => return Ok(()),
    };
    Err(RekallError::conflict(message))
}

/// A write the records refuse now is a conflict that names its change.
fn refused(change: &knowledge_change::Model, failure: RekallError) -> RekallError {
    match failure {
        RekallError::IllegalArgument(message) | RekallError::Conflict(message) => {
            let title = KnowledgeChangeView::of(change).title;
            RekallError::conflict(format!("'{title}' could not be applied: {message} Nothing was changed."))
        }
        other => other,
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/service/knowledge_decision_service_tests.rs"]
mod tests;
