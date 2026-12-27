use std::collections::HashSet;

use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{principle_set, task, task_principle_set};

use crate::principle::{followed_sets, sets_named, with_languages, NamedSet, PrincipleGroupView, PrincipleOrigin, ProjectPrincipleService};
use crate::step::model::named_addition::NamedAddition;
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
        let rows = sets_named(&followed, names)?.into_iter().map(|set_id| self.row(task, Some(step_id), set_id)).collect();
        repo::task_principle_set::replace(tx.db(), task.id, Some(step_id), rows).await
    }

    pub async fn add_in(&self, tx: &Tx, task: &task::Model, step_id: Option<Id>, names: &[String]) -> Result<NamedAddition> {
        let groups = self.principles.of_project_in(tx, task.project_id).await?;
        let requested: HashSet<Id> = sets_named(&followed_sets(&groups), names)?.into_iter().collect();
        let rows = repo::task_principle_set::list_of_task(tx.db(), task.id).await?;
        let held: HashSet<Id> = rows.into_iter().filter(|row| row.step_id == step_id).map(|row| row.set_id).collect();
        let new: Vec<task_principle_set::Model> = requested.difference(&held).map(|set_id| self.row(task, step_id, *set_id)).collect();
        let changed = !new.is_empty();
        repo::task_principle_set::add(tx.db(), new).await?;
        let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
        let groups = newly_brought(groups, &sets, &requested, &held);
        Ok(NamedAddition { groups, changed })
    }

    fn row(&self, task: &task::Model, step_id: Option<Id>, set_id: Id) -> task_principle_set::Model {
        task_principle_set::Model { id: Id::random(), task_id: task.id, step_id, set_id, created_at: self.ctx.now() }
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

fn newly_brought(
    groups: Vec<PrincipleGroupView>,
    sets: &[principle_set::Model],
    requested: &HashSet<Id>,
    held: &HashSet<Id>,
) -> Vec<PrincipleGroupView> {
    let loaded = with_languages(sets, held);
    let wanted: HashSet<Id> = with_languages(sets, requested).into_iter().filter(|id| requested.contains(id) || !loaded.contains(id)).collect();
    groups.into_iter().filter(|group| matches!(&group.origin, PrincipleOrigin::Set { id, .. } if wanted.contains(id))).collect()
}

#[cfg(test)]
#[path = "../../../tests/unit/step/service/step_principle_service_tests.rs"]
mod tests;
