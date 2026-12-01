//! The changes proposed to the projects' knowledge bases: a project's waiting and decided ones, how
//! many wait on each project, and the move that decides one.

use rekall_core::knowledge::KnowledgeChangeView;
use rekall_core::{in_read, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{knowledge_change, project, KnowledgeAction, KnowledgeChangeState, KnowledgeChangeStatus};
use sea_orm::ConnectionTrait;

use crate::knowledge::rule::standing_rules;
use crate::knowledge::rule::trial_rules::{self, ReversalOutcome};
use crate::knowledge::{KnowledgeChangesView, PendingChangeView, PendingCountView, SettledChangeView, TrialView};

#[derive(Clone)]
pub struct KnowledgeChangeService {
    ctx: Ctx,
}

impl KnowledgeChangeService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn list(&self, project_id: Id) -> Result<KnowledgeChangesView> {
        in_read!(&self.ctx, |tx| {
            let project = repo::project::require(tx.db(), project_id).await?;
            let waiting = repo::knowledge_change::list_pending_of_project(tx.db(), project_id).await?;
            let decided = repo::knowledge_change::list_settled_of_project(tx.db(), project_id).await?;
            let history: Vec<knowledge_change::Model> = waiting.iter().chain(&decided).cloned().collect();
            Ok::<_, RekallError>(KnowledgeChangesView {
                pending: pending_views(tx.db(), &project, &waiting, &history).await?,
                settled: settled_views(tx.db(), &project, &decided).await?,
            })
        })
    }

    pub async fn pending_counts(&self) -> Result<Vec<PendingCountView>> {
        in_read!(&self.ctx, |tx| {
            let waiting = repo::knowledge_change::list_pending(tx.db()).await?;
            let counts = waiting.chunk_by(|one, next| one.project_id == next.project_id);
            Ok::<_, RekallError>(counts.map(|of_one| PendingCountView { project_id: of_one[0].project_id, count: of_one.len() }).collect())
        })
    }

    pub(in crate::knowledge) async fn project_in(&self, tx: &Tx, project_id: Id) -> Result<project::Model> {
        repo::project::require(tx.db(), project_id).await
    }

    /// A change still waiting; a decided one cannot be decided again.
    pub(in crate::knowledge) async fn require_pending_in(&self, tx: &Tx, id: Id) -> Result<knowledge_change::Model> {
        let change = repo::knowledge_change::require(tx.db(), id).await?;
        if change.state != KnowledgeChangeState::Pending {
            return Err(RekallError::conflict(format!("This change was already {}.", change.state.name().to_lowercase())));
        }
        Ok(change)
    }

    pub(in crate::knowledge) async fn pending_in(&self, tx: &Tx, project_id: Id) -> Result<Vec<knowledge_change::Model>> {
        repo::knowledge_change::list_pending_of_project(tx.db(), project_id).await
    }

    /// Every change of the project, waiting and decided.
    pub(in crate::knowledge) async fn history_in(&self, tx: &Tx, project_id: Id) -> Result<Vec<knowledge_change::Model>> {
        let mut history = self.pending_in(tx, project_id).await?;
        history.extend(repo::knowledge_change::list_settled_of_project(tx.db(), project_id).await?);
        Ok(history)
    }

    pub(in crate::knowledge) async fn settle_in(
        &self,
        tx: &Tx,
        change: &knowledge_change::Model,
        state: KnowledgeChangeState,
    ) -> Result<KnowledgeChangeView> {
        let now = self.ctx.now();
        let settled = knowledge_change::Model { state, decided_at: Some(now), ..change.clone() };
        Ok(KnowledgeChangeView::of(&repo::update_if_changed(tx.db(), change, settled, now).await?))
    }
}

async fn pending_views(
    db: &impl ConnectionTrait,
    project: &project::Model,
    waiting: &[knowledge_change::Model],
    history: &[knowledge_change::Model],
) -> Result<Vec<PendingChangeView>> {
    let mut views = Vec::with_capacity(waiting.len());
    for change in waiting {
        let standing = standing_rules::standing(db, project, change, history).await?;
        views.push(PendingChangeView { change: KnowledgeChangeView::of(change), stale: standing.stale, blocker: standing.blocker });
    }
    Ok(views)
}

async fn settled_views(db: &impl ConnectionTrait, project: &project::Model, decided: &[knowledge_change::Model]) -> Result<Vec<SettledChangeView>> {
    let mut views = Vec::with_capacity(decided.len());
    for change in decided {
        let restorable_version_id = restorable_version(db, change).await?;
        let trial = trial_view(db, project, change, decided).await?;
        views.push(SettledChangeView { change: KnowledgeChangeView::of(change), restorable_version_id, trial });
    }
    Ok(views)
}

/// What a person can do with a restructure's applied or reverted change, and why not when they cannot.
async fn trial_view(
    db: &impl ConnectionTrait,
    project: &project::Model,
    change: &knowledge_change::Model,
    decided: &[knowledge_change::Model],
) -> Result<Option<TrialView>> {
    let Some(run_id) = change.run_id else {
        return Ok(None);
    };
    let run: Vec<knowledge_change::Model> = decided.iter().filter(|other| other.run_id == Some(run_id)).cloned().collect();
    match change.status() {
        KnowledgeChangeStatus::OnTrial | KnowledgeChangeStatus::Kept => {
            let edited_since = trial_rules::edited_since(db, project, change).await?;
            Ok(Some(match trial_rules::reversal(db, project, change, &run).await? {
                ReversalOutcome::Ready(reversal) => TrialView {
                    also_reverts: reversal.changes.iter().skip(1).map(|other| other.id).collect(),
                    edited_since,
                    refusal: None,
                },
                ReversalOutcome::Refused(why) => TrialView { also_reverts: Vec::new(), edited_since, refusal: Some(why) },
            }))
        }
        KnowledgeChangeStatus::Reverted => {
            let history: Vec<knowledge_change::Model> = decided.to_vec();
            let stale = standing_rules::standing(db, project, change, &history).await?.stale;
            let refusal = stale.then(|| "Its record is not as it was before the restructure. Apply the changes before it first.".to_string());
            Ok(Some(TrialView { also_reverts: Vec::new(), edited_since: false, refusal }))
        }
        _ => Ok(None),
    }
}

/// The version that brings back what an accepted removal took, while the record is still gone.
async fn restorable_version(db: &impl ConnectionTrait, change: &knowledge_change::Model) -> Result<Option<Id>> {
    if change.action != KnowledgeAction::Remove || change.state != KnowledgeChangeState::Accepted {
        return Ok(None);
    }
    let Some(version) = repo::knowledge_version::find_of_change(db, change.id).await? else {
        return Ok(None);
    };
    let page = repo::project_section::find_by_id(db, version.record_id).await?;
    let component = repo::project_component::find_by_id(db, version.record_id).await?;
    Ok((page.is_none() && component.is_none()).then_some(version.id))
}
