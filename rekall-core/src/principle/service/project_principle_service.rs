use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{principle, principle_set, principle_topic};

use crate::principle::rule::library_order::library_order;
use crate::principle::rule::topic_rules::in_topic_order;
use crate::principle::{PrincipleGroupView, PrincipleOrigin};
use crate::{in_read, Ctx, Tx};

/// What applies to a project, from general to specific: each language followed by its frameworks,
/// then the project's own.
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
        let topics = repo::principle_topic::list_in_order(tx.db()).await?;
        let mut groups = self.shared_groups(tx, project_id, &topics).await?;
        let own = repo::principle::list_of_project(tx.db(), project_id).await?;
        groups.extend(group(PrincipleOrigin::Project, &topics, own.iter())?);
        Ok(groups)
    }

    async fn shared_groups(&self, tx: &Tx, project_id: Id, topics: &[principle_topic::Model]) -> Result<Vec<PrincipleGroupView>> {
        let sets = library_order(repo::principle_set::list_oldest_first(tx.db()).await?);
        let whole = repo::project_principle_set::set_ids_of_project(tx.db(), project_id).await?;
        let picked = repo::principle::list_picked(tx.db(), project_id).await?;
        let left_out = repo::project_principle_exclusion::principle_ids_of_project(tx.db(), project_id).await?;
        let mut groups = Vec::new();
        for set in &sets {
            let adopted = whole.contains(&set.id);
            let taken = if adopted {
                all_but(tx, set.id, &left_out).await?
            } else {
                picked.iter().filter(|principle| principle.set_id == Some(set.id)).cloned().collect()
            };
            groups.extend(group(set_origin(set, &sets, adopted), topics, taken.iter())?);
        }
        Ok(groups)
    }
}

async fn all_but(tx: &Tx, set_id: Id, left_out: &[Id]) -> Result<Vec<principle::Model>> {
    let mut principles = repo::principle::list_of_set(tx.db(), set_id).await?;
    principles.retain(|principle| !left_out.contains(&principle.id));
    Ok(principles)
}

fn set_origin(set: &principle_set::Model, sets: &[principle_set::Model], adopted: bool) -> PrincipleOrigin {
    let language = sets.iter().find(|other| Some(other.id) == set.parent_id).map(|other| other.name.clone());
    PrincipleOrigin::Set { id: set.id, name: set.name.clone(), language, adopted }
}

fn group<'a>(
    origin: PrincipleOrigin,
    topics: &[principle_topic::Model],
    principles: impl Iterator<Item = &'a principle::Model>,
) -> Result<Option<PrincipleGroupView>> {
    let principles = in_topic_order(topics, principles)?;
    Ok((!principles.is_empty()).then_some(PrincipleGroupView { origin, principles }))
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/project_principle_service_tests.rs"]
mod tests;
