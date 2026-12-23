use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{principle, principle_set};

use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};
use crate::{in_read, Ctx, Tx};

/// What applies to a project: its adopted sets, then the sets it only picks from, then its own.
#[derive(Clone)]
pub struct ProjectPrincipleService {
    ctx: Ctx,
}

impl ProjectPrincipleService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn of_project(&self, project_id: Id) -> Result<Vec<PrincipleGroupView>> {
        in_read!(&self.ctx, |tx| self.of_project_in(&tx, project_id).await)
    }

    pub async fn of_project_in(&self, tx: &Tx, project_id: Id) -> Result<Vec<PrincipleGroupView>> {
        let adopted = repo::principle_set::list_adopted(tx.db(), project_id).await?;
        let mut groups = self.adopted_groups(tx, &adopted).await?;
        groups.extend(self.picked_groups(tx, project_id, &adopted).await?);
        let own = repo::principle::list_of_project(tx.db(), project_id).await?;
        groups.extend(group(PrincipleOrigin::Project, own.iter()));
        Ok(groups)
    }

    async fn adopted_groups(&self, tx: &Tx, adopted: &[principle_set::Model]) -> Result<Vec<PrincipleGroupView>> {
        let mut groups = Vec::new();
        for set in adopted {
            let principles = repo::principle::list_of_set(tx.db(), set.id).await?;
            groups.extend(group(set_origin(set, true), principles.iter()));
        }
        Ok(groups)
    }

    /// A pick of a principle whose set is adopted adds nothing: the set's own group already holds it.
    async fn picked_groups(&self, tx: &Tx, project_id: Id, adopted: &[principle_set::Model]) -> Result<Vec<PrincipleGroupView>> {
        let picked = repo::principle::list_picked(tx.db(), project_id).await?;
        let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
        let groups = sets.iter().filter(|set| !adopted.contains(set)).filter_map(|set| {
            let of_set = picked.iter().filter(|principle| principle.set_id == Some(set.id));
            group(set_origin(set, false), of_set)
        });
        Ok(groups.collect())
    }
}

fn set_origin(set: &principle_set::Model, adopted: bool) -> PrincipleOrigin {
    PrincipleOrigin::Set { id: set.id, name: set.name.clone(), adopted }
}

fn group<'a>(origin: PrincipleOrigin, principles: impl Iterator<Item = &'a principle::Model>) -> Option<PrincipleGroupView> {
    let principles: Vec<PrincipleView> = principles.map(PrincipleView::of).collect();
    (!principles.is_empty()).then_some(PrincipleGroupView { origin, principles })
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/project_principle_service_tests.rs"]
mod tests;
