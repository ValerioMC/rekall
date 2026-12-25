use rekall_core::principle::{PrincipleGroupView, PrincipleStreamEvent, ProjectPrincipleService};
use rekall_core::{in_read, in_write, Ctx, Tx};
use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::repository as repo;

use crate::principle::{PrincipleChoiceCommand, ProjectPrinciplesView};

/// A project's choice of shared principles, read and replaced whole.
#[derive(Clone)]
pub struct PrincipleAdoptionService {
    ctx: Ctx,
    applying: ProjectPrincipleService,
}

impl PrincipleAdoptionService {
    pub fn new(ctx: Ctx, applying: ProjectPrincipleService) -> Self {
        Self { ctx, applying }
    }

    pub async fn of_project(&self, project_id: Id) -> Result<ProjectPrinciplesView> {
        in_read!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            self.view_in(&tx, project_id).await
        })
    }

    pub async fn replace(&self, project_id: Id, command: PrincipleChoiceCommand) -> Result<ProjectPrinciplesView> {
        in_write!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            let view = self.replace_in(&tx, project_id, command).await?;
            tx.publish(PrincipleStreamEvent { project_id: Some(project_id) });
            Ok::<_, RekallError>(view)
        })
    }

    pub(in crate::principle) async fn replace_in(&self, tx: &Tx, project_id: Id, command: PrincipleChoiceCommand) -> Result<ProjectPrinciplesView> {
        for set_id in &command.set_ids {
            repo::principle_set::require(tx.db(), *set_id).await?;
        }
        let picks = picks_outside(tx, &command).await?;
        let left_out = left_out_inside(tx, &command).await?;
        repo::project_principle_set::replace_of_project(tx.db(), project_id, &command.set_ids).await?;
        repo::project_principle::replace_of_project(tx.db(), project_id, &picks).await?;
        repo::project_principle_exclusion::replace_of_project(tx.db(), project_id, &left_out).await?;
        self.view_in(tx, project_id).await
    }

    async fn view_in(&self, tx: &Tx, project_id: Id) -> Result<ProjectPrinciplesView> {
        let groups = self.applying.of_project_in(tx, project_id).await?;
        Ok(ProjectPrinciplesView {
            set_ids: repo::project_principle_set::set_ids_of_project(tx.db(), project_id).await?,
            principle_ids: repo::project_principle::principle_ids_of_project(tx.db(), project_id).await?,
            left_out_ids: repo::project_principle_exclusion::principle_ids_of_project(tx.db(), project_id).await?,
            total_characters: characters(&groups),
            groups,
        })
    }
}

/// The picks worth keeping: one whose set is adopted whole is dropped, and a project's own is refused.
async fn picks_outside(tx: &Tx, command: &PrincipleChoiceCommand) -> Result<Vec<Id>> {
    let mut picks = Vec::new();
    for id in &command.principle_ids {
        let principle = repo::principle::require(tx.db(), *id).await?;
        let Some(set_id) = principle.set_id else {
            return Err(RekallError::illegal(format!("'{}' is a project's own principle and cannot be picked.", principle.title)));
        };
        if !command.set_ids.contains(&set_id) {
            picks.push(principle.id);
        }
    }
    Ok(picks)
}

async fn left_out_inside(tx: &Tx, command: &PrincipleChoiceCommand) -> Result<Vec<Id>> {
    let mut left_out = Vec::new();
    for id in &command.left_out_ids {
        let principle = repo::principle::require(tx.db(), *id).await?;
        let Some(set_id) = principle.set_id else {
            return Err(RekallError::illegal(format!("'{}' is a project's own principle and cannot be left out.", principle.title)));
        };
        if command.set_ids.contains(&set_id) {
            left_out.push(principle.id);
        }
    }
    Ok(left_out)
}

fn characters(groups: &[PrincipleGroupView]) -> usize {
    groups.iter().flat_map(|group| &group.principles).map(|principle| jstr::len(&principle.body_markdown)).sum()
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_adoption_service_tests.rs"]
mod tests;
