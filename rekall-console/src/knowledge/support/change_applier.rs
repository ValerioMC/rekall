use rekall_core::knowledge::rule::version_rules;
use rekall_core::knowledge::Replacement;
use rekall_core::{Ctx, Tx};
use rekall_kernel::{Id, InternalFailure, RekallError, Result};
use rekall_store::{knowledge_change, project, KnowledgeAction, KnowledgeSubject, VersionSnapshot};

use crate::knowledge::KnowledgeWriters;

/// Writes one accepted change through the services of the records it touches, keeping a version of
/// whatever it replaces.
#[derive(Clone)]
pub(in crate::knowledge) struct ChangeApplier {
    pub(super) ctx: Ctx,
    pub(super) writers: KnowledgeWriters,
}

impl ChangeApplier {
    pub(in crate::knowledge) fn new(ctx: Ctx, writers: KnowledgeWriters) -> Self {
        Self { ctx, writers }
    }

    pub(in crate::knowledge) async fn apply_in(&self, tx: &mut Tx, project: &project::Model, change: &knowledge_change::Model) -> Result<()> {
        match change.subject {
            KnowledgeSubject::Page => self.apply_page_in(tx, project, change).await,
            KnowledgeSubject::Coordinate => self.apply_coordinate_in(tx, project, change).await,
            KnowledgeSubject::Component => self.apply_component_in(tx, project, change).await,
            KnowledgeSubject::Blueprint => self.apply_blueprint_in(tx, project, change).await,
        }
    }

    pub(super) async fn keep_in(&self, tx: &Tx, change: &knowledge_change::Model, record_id: Id, state: VersionSnapshot) -> Result<()> {
        let replacement = Replacement {
            project_id: change.project_id,
            record_id,
            why: why(change.subject, change.action),
            sources: change.source_task_codes.0.clone(),
            change_id: Some(change.id),
        };
        version_rules::keep(tx.db(), replacement, state, self.ctx.now()).await
    }
}

fn why(subject: KnowledgeSubject, action: KnowledgeAction) -> &'static str {
    match (subject, action) {
        (KnowledgeSubject::Coordinate, KnowledgeAction::Add) => "Replaced by an accepted new entry",
        (KnowledgeSubject::Coordinate, KnowledgeAction::Rewrite) => "Replaced by an accepted entry rewrite",
        (KnowledgeSubject::Coordinate, KnowledgeAction::Remove) => "Replaced by an accepted entry removal",
        (_, KnowledgeAction::Remove) => "Replaced by an accepted removal",
        _ => "Replaced by an accepted rewrite",
    }
}

/// A change that passed the rules and no longer holds what its action needs.
pub(super) fn corrupt(change: &knowledge_change::Model) -> RekallError {
    RekallError::internal(InternalFailure::CorruptData, format!("Change {} does not hold what its action needs", change.id))
}

/// The record an accepted change was about, which its standing said is there.
pub(super) fn gone(what: &str) -> RekallError {
    RekallError::conflict(format!("The {what} is no longer there."))
}
