use rekall_kernel::{RekallError, Result};
use rekall_store::{principle_set, principle_topic};
use rekall_store::repository::{self as repo, equals_ignore_case};

use crate::principle::rule::library_order::library_order;
use crate::principle::rule::title_rules::kept;
use crate::principle::rule::topic_rules::in_topic_order;
use crate::principle::{PrincipleGroupView, ProjectPrincipleService, SharedPrincipleSetView};
use crate::{in_read, load, Ctx, ProjectRef, Tx};

/// What a session reads of the principles: the shared sets, and what applies to a project.
#[derive(Clone)]
pub struct PrincipleLibraryService {
    ctx: Ctx,
    applying: ProjectPrincipleService,
}

impl PrincipleLibraryService {
    pub fn new(ctx: Ctx, applying: ProjectPrincipleService) -> Self {
        Self { ctx, applying }
    }

    pub async fn sets(&self) -> Result<Vec<SharedPrincipleSetView>> {
        in_read!(&self.ctx, |tx| {
            let topics = repo::principle_topic::list_in_order(tx.db()).await?;
            let mut library = Vec::new();
            for set in library_order(repo::principle_set::list_oldest_first(tx.db()).await?) {
                library.push(view_of(&tx, set, &topics).await?);
            }
            Ok::<_, RekallError>(library)
        })
    }

    /// The set of that name, ignoring case, or a 404 listing the names there are.
    pub async fn set(&self, name: &str) -> Result<SharedPrincipleSetView> {
        in_read!(&self.ctx, |tx| {
            let wanted = kept(Some(name));
            let sets = library_order(repo::principle_set::list_oldest_first(tx.db()).await?);
            match sets.iter().find(|set| equals_ignore_case(&set.name, &wanted)) {
                Some(set) => view_of(&tx, set.clone(), &repo::principle_topic::list_in_order(tx.db()).await?).await,
                None => Err(no_such_set(&wanted, &sets)),
            }
        })
    }

    pub async fn applying_to(&self, project_ref: &ProjectRef) -> Result<Vec<PrincipleGroupView>> {
        in_read!(&self.ctx, |tx| {
            let project = load::resolve_project(tx.db(), project_ref).await?;
            self.applying.of_project_in(&tx, project.id).await
        })
    }
}

async fn view_of(tx: &Tx, set: principle_set::Model, topics: &[principle_topic::Model]) -> Result<SharedPrincipleSetView> {
    let principles = in_topic_order(topics, repo::principle::list_of_set(tx.db(), set.id).await?.iter())?;
    Ok(SharedPrincipleSetView { name: set.name, description: set.description, principles })
}

fn no_such_set(wanted: &str, sets: &[principle_set::Model]) -> RekallError {
    let names: Vec<&str> = sets.iter().map(|set| set.name.as_str()).collect();
    let held = if names.is_empty() { "There are no sets yet".to_string() } else { format!("The sets are: {}", names.join(", ")) };
    RekallError::unknown_anchor(format!("No principle set named '{wanted}'. {held}."))
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_library_service_tests.rs"]
mod tests;
