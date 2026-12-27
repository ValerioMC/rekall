use rekall_core::principle::{
    kept, kept_description, known_by_name, library_order, require_recognition, stored_lines, PrincipleStreamEvent,
};
use rekall_core::{in_read, in_write, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository::{self as repo, equals_ignore_case};
use rekall_store::{principle, principle_set, project};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::principle::{LibraryPrincipleView, PrincipleSetCommand, PrincipleSetView, PrincipleUseView};

#[derive(Clone)]
pub struct PrincipleSetService {
    ctx: Ctx,
}

impl PrincipleSetService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    /// The library: every set with its principles and the projects that use them, in library order.
    pub async fn list(&self) -> Result<Vec<PrincipleSetView>> {
        in_read!(&self.ctx, |tx| {
            let mut library = Vec::new();
            for set in library_order(repo::principle_set::list_oldest_first(tx.db()).await?) {
                library.push(view_of(&tx, set).await?);
            }
            Ok::<_, RekallError>(library)
        })
    }

    pub async fn create(&self, command: PrincipleSetCommand) -> Result<PrincipleSetView> {
        in_write!(&self.ctx, |tx| {
            let set = self.create_in(&tx, command).await?;
            tx.publish(PrincipleStreamEvent { project_id: None });
            view_of(&tx, set).await
        })
    }

    pub async fn update(&self, id: Id, command: PrincipleSetCommand) -> Result<PrincipleSetView> {
        in_write!(&self.ctx, |tx| {
            let before = repo::principle_set::require(tx.db(), id).await?;
            let after = edited(&before, &command);
            if after.name != before.name {
                require_not_general(&before, "be renamed. Change its description instead, or create a language with the name you want")?;
                require_name_free(&tx, &after, Some(id)).await?;
            }
            require_recognition(&after)?;
            self.save_in(&mut tx, &before, after).await
        })
    }

    pub async fn move_under(&self, id: Id, parent_id: Option<Id>) -> Result<PrincipleSetView> {
        in_write!(&self.ctx, |tx| {
            let before = repo::principle_set::require(tx.db(), id).await?;
            let after = moved(&before, parent_id);
            if after.parent_id != before.parent_id {
                require_not_general(&before, "be moved: it comes before every language. Move single principles out of it instead")?;
                if let Some(parent_id) = parent_id {
                    require_can_become_framework(&tx, &before, parent_id).await?;
                }
                require_name_free(&tx, &after, Some(id)).await?;
            }
            self.save_in(&mut tx, &before, after).await
        })
    }

    /// Takes the set's principles with it, and every project's use of them.
    pub async fn delete(&self, id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            let set = repo::principle_set::require(tx.db(), id).await?;
            require_not_general(&set, "be deleted. Delete the principles in it, or stop following it in a project")?;
            require_no_frameworks(&tx, &set, "Move or delete").await?;
            principle_set::Entity::delete_by_id(set.id).exec(tx.db()).await?;
            tx.publish(PrincipleStreamEvent { project_id: None });
            Ok::<_, RekallError>(())
        })
    }

    pub(in crate::principle) async fn create_in(&self, tx: &Tx, command: PrincipleSetCommand) -> Result<principle_set::Model> {
        let now = self.ctx.now();
        let language = match command.parent_id {
            Some(parent_id) => Some(require_language(tx, parent_id).await?),
            None => None,
        };
        let name = kept(command.name.as_deref());
        let known = known_by_name(language.as_ref().map(|language| language.name.as_str()), &name);
        let set = principle_set::Model {
            id: Id::random(),
            parent_id: command.parent_id,
            name,
            description: kept_description(command.description.as_deref()),
            general: false,
            file_patterns: stored_lines(command.file_patterns.as_deref().unwrap_or(&known.file_patterns)),
            package_names: stored_lines(command.package_names.as_deref().unwrap_or(&known.package_names)),
            created_at: now,
            updated_at: now,
        };
        require_name_free(tx, &set, None).await?;
        set.validate()?;
        require_recognition(&set)?;
        set.clone().into_active_model().insert(tx.db()).await?;
        Ok(set)
    }

    async fn save_in(&self, tx: &mut Tx, before: &principle_set::Model, after: principle_set::Model) -> Result<PrincipleSetView> {
        let changed = after != *before;
        let saved = repo::update_if_changed(tx.db(), before, after, self.ctx.now()).await?;
        if changed {
            tx.publish(PrincipleStreamEvent { project_id: None });
        }
        view_of(tx, saved).await
    }
}

fn edited(before: &principle_set::Model, command: &PrincipleSetCommand) -> principle_set::Model {
    let mut after = before.clone();
    if let Some(name) = command.name.as_deref() {
        after.name = kept(Some(name));
    }
    if let Some(description) = command.description.as_deref() {
        after.description = kept_description(Some(description));
    }
    if let Some(patterns) = &command.file_patterns {
        after.file_patterns = stored_lines(patterns);
    }
    if let Some(packages) = &command.package_names {
        after.package_names = stored_lines(packages);
    }
    after
}

fn moved(before: &principle_set::Model, parent_id: Option<Id>) -> principle_set::Model {
    let package_names = parent_id.and(before.package_names.clone());
    principle_set::Model { parent_id, package_names, ..before.clone() }
}

fn require_not_general(set: &principle_set::Model, refusal: &str) -> Result<()> {
    if set.general {
        return Err(RekallError::conflict(format!("General cannot {refusal}.")));
    }
    Ok(())
}

async fn require_language(tx: &Tx, id: Id) -> Result<principle_set::Model> {
    let language = repo::principle_set::require(tx.db(), id).await?;
    if language.general {
        return Err(RekallError::illegal("General holds no frameworks: its principles hold in any language. Choose the language the framework belongs to."));
    }
    if language.parent_id.is_some() {
        return Err(RekallError::illegal(format!("'{}' is a framework: a framework belongs to a language.", language.name)));
    }
    Ok(language)
}

async fn require_can_become_framework(tx: &Tx, set: &principle_set::Model, parent_id: Id) -> Result<()> {
    if parent_id == set.id {
        return Err(RekallError::illegal(format!("'{}' cannot be a framework of itself.", set.name)));
    }
    require_language(tx, parent_id).await?;
    require_no_frameworks(tx, set, "Move or delete").await
}

async fn require_no_frameworks(tx: &Tx, set: &principle_set::Model, remedy: &str) -> Result<()> {
    let mut frameworks = repo::principle_set::list_frameworks_of(tx.db(), set.id).await?;
    frameworks.sort_by_cached_key(|framework| framework.name.to_lowercase());
    let names: Vec<&str> = frameworks.iter().map(|framework| framework.name.as_str()).collect();
    let (held, them) = match names.len() {
        0 => return Ok(()),
        1 => ("1 framework".to_string(), "it"),
        count => (format!("{count} frameworks"), "them"),
    };
    let message = format!("'{}' still holds {held}: {}. {remedy} {them} first.", set.name, names.join(", "));
    Err(RekallError::conflict(message))
}

async fn require_name_free(tx: &Tx, set: &principle_set::Model, except: Option<Id>) -> Result<()> {
    let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
    let taken = sets
        .iter()
        .find(|other| Some(other.id) != except && other.parent_id == set.parent_id && equals_ignore_case(&other.name, &set.name));
    match taken {
        Some(existing) if existing.general => {
            Err(RekallError::conflict("'General' already exists, for principles that hold in any language. Write them there, or choose another name."))
        }
        Some(existing) => Err(RekallError::conflict(format!("A {} named '{}' already exists.", level_of(set), existing.name))),
        None => Ok(()),
    }
}

fn level_of(set: &principle_set::Model) -> &'static str {
    if set.parent_id.is_some() {
        "framework"
    } else {
        "language"
    }
}

async fn view_of(tx: &Tx, set: principle_set::Model) -> Result<PrincipleSetView> {
    let adopting = repo::project_principle_set::projects_using(tx.db(), set.id).await?;
    let mut principles = Vec::new();
    let mut using = adopting.clone();
    for principle in repo::principle::list_of_set(tx.db(), set.id).await? {
        let projects = repo::project_principle::projects_using(tx.db(), &principle).await?;
        using.extend(projects.clone());
        principles.push(library_principle(tx, principle, projects, &adopting).await?);
    }
    Ok(PrincipleSetView::of(set, principles, uses(using, &adopting)))
}

async fn library_principle(
    tx: &Tx,
    principle: principle::Model,
    projects: Vec<project::Model>,
    adopting: &[project::Model],
) -> Result<LibraryPrincipleView> {
    let excluding = repo::project_principle_exclusion::project_ids_excluding(tx.db(), principle.id).await?;
    let mut left_out = repo::project::find_by_ids(tx.db(), excluding).await?;
    left_out.retain(|project| !projects.iter().any(|using| using.id == project.id));
    Ok(LibraryPrincipleView::of(principle, uses(projects, adopting), uses(left_out, adopting)))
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
