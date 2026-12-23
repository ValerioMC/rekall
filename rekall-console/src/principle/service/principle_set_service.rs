use rekall_core::principle::PrincipleStreamEvent;
use rekall_core::{in_read, in_write, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository::{self as repo, equals_ignore_case};
use rekall_store::{principle, principle_set, project};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::principle::rule::title_rules;
use crate::principle::{LibraryPrincipleView, PrincipleSetCommand, PrincipleSetView, PrincipleUseView};

#[derive(Clone)]
pub struct PrincipleSetService {
    ctx: Ctx,
}

impl PrincipleSetService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    /// The library: every set with its principles and the projects that use them.
    pub async fn list(&self) -> Result<Vec<PrincipleSetView>> {
        in_read!(&self.ctx, |tx| {
            let mut library = Vec::new();
            for set in repo::principle_set::list_oldest_first(tx.db()).await? {
                library.push(view_of(&tx, set).await?);
            }
            Ok::<_, RekallError>(library)
        })
    }

    pub async fn create(&self, command: PrincipleSetCommand) -> Result<PrincipleSetView> {
        in_write!(&self.ctx, |tx| {
            let now = self.ctx.now();
            let set = principle_set::Model {
                id: Id::random(),
                name: title_rules::kept(command.name.as_deref()),
                description: description_of(command.description.as_deref()),
                created_at: now,
                updated_at: now,
            };
            require_name_free(&tx, &set.name, None).await?;
            set.validate()?;
            set.clone().into_active_model().insert(tx.db()).await?;
            tx.publish(PrincipleStreamEvent { project_id: None });
            view_of(&tx, set).await
        })
    }

    pub async fn update(&self, id: Id, command: PrincipleSetCommand) -> Result<PrincipleSetView> {
        in_write!(&self.ctx, |tx| {
            let before = repo::principle_set::require(tx.db(), id).await?;
            let after = edited(&before, &command);
            if after.name != before.name {
                require_name_free(&tx, &after.name, Some(id)).await?;
            }
            let changed = after != before;
            let saved = repo::update_if_changed(tx.db(), &before, after, self.ctx.now()).await?;
            if changed {
                tx.publish(PrincipleStreamEvent { project_id: None });
            }
            view_of(&tx, saved).await
        })
    }

    /// Takes the set's principles with it, and every project's use of them.
    pub async fn delete(&self, id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            let set = repo::principle_set::require(tx.db(), id).await?;
            principle_set::Entity::delete_by_id(set.id).exec(tx.db()).await?;
            tx.publish(PrincipleStreamEvent { project_id: None });
            Ok::<_, RekallError>(())
        })
    }
}

fn edited(before: &principle_set::Model, command: &PrincipleSetCommand) -> principle_set::Model {
    let mut after = before.clone();
    if let Some(name) = command.name.as_deref() {
        after.name = title_rules::kept(Some(name));
    }
    if let Some(description) = command.description.as_deref() {
        after.description = description_of(Some(description));
    }
    after
}

fn description_of(written: Option<&str>) -> Option<String> {
    Some(title_rules::kept(written)).filter(|description| !description.is_empty())
}

async fn require_name_free(tx: &Tx, name: &str, except: Option<Id>) -> Result<()> {
    let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
    match sets.iter().find(|set| Some(set.id) != except && equals_ignore_case(&set.name, name)) {
        Some(existing) => Err(RekallError::conflict(format!("A set named '{}' already exists.", existing.name))),
        None => Ok(()),
    }
}

async fn view_of(tx: &Tx, set: principle_set::Model) -> Result<PrincipleSetView> {
    let adopting = repo::project_principle_set::projects_using(tx.db(), set.id).await?;
    let mut principles = Vec::new();
    let mut using = adopting.clone();
    for principle in repo::principle::list_of_set(tx.db(), set.id).await? {
        let projects = repo::project_principle::projects_using(tx.db(), &principle).await?;
        using.extend(projects.clone());
        principles.push(library_principle(principle, projects, &adopting));
    }
    Ok(PrincipleSetView::of(set, principles, uses(using, &adopting)))
}

fn library_principle(principle: principle::Model, projects: Vec<project::Model>, adopting: &[project::Model]) -> LibraryPrincipleView {
    LibraryPrincipleView::of(principle, uses(projects, adopting))
}

/// Each project once, those that adopt the set first, then by title.
fn uses(mut projects: Vec<project::Model>, adopting: &[project::Model]) -> Vec<PrincipleUseView> {
    let adopts = |project: &project::Model| adopting.iter().any(|other| other.id == project.id);
    projects.sort_by_cached_key(|project| (!adopts(project), project.title.to_lowercase(), project.id));
    projects.dedup_by_key(|project| project.id);
    projects
        .into_iter()
        .map(|project| PrincipleUseView { adopts_set: adopts(&project), project_id: project.id, project_title: project.title })
        .collect()
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_set_service_tests.rs"]
mod tests;
