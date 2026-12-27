use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{task, task_principle_set};

use crate::principle::{followed_sets, sets_named, NamedSet, ProjectPrincipleService};
use crate::step::model::step_rules::require_sets_named;
use crate::{Ctx, Tx};

#[derive(Clone)]
pub(in crate::step) struct StepPrincipleService {
    ctx: Ctx,
    principles: ProjectPrincipleService,
}

impl StepPrincipleService {
    pub fn new(ctx: Ctx) -> Self {
        let principles = ProjectPrincipleService::new(ctx.clone());
        Self { ctx, principles }
    }

    pub async fn save_in(&self, tx: &Tx, task: &task::Model, step_id: Id, names: &[String]) -> Result<()> {
        let followed = self.followed_in(tx, task.project_id).await?;
        let rows = sets_named(&followed, names)?
            .into_iter()
            .map(|set_id| task_principle_set::Model { id: Id::random(), task_id: task.id, step_id: Some(step_id), set_id, created_at: self.ctx.now() })
            .collect();
        repo::task_principle_set::replace(tx.db(), task.id, Some(step_id), rows).await
    }

    pub async fn require_named_in(&self, tx: &Tx, project_id: Id, unnamed: &[&str]) -> Result<()> {
        if unnamed.is_empty() {
            return Ok(());
        }
        require_sets_named(&self.followed_in(tx, project_id).await?, unnamed)
    }

    async fn followed_in(&self, tx: &Tx, project_id: Id) -> Result<Vec<NamedSet>> {
        Ok(followed_sets(&self.principles.of_project_in(tx, project_id).await?))
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/step/service/step_principle_service_tests.rs"]
mod tests;
