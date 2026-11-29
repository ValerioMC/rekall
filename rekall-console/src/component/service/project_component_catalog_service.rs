//! What a person does to a project's components: list them, add one, edit it, put them in order,
//! delete one. A session writes them through `rekall_component` and reads them through the project's context.

use std::collections::HashSet;

use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::project_component;
use rekall_store::repository as repo;
use rekall_core::component::rule::rules;
use rekall_core::component::{ComponentStreamEvent, ProjectComponentView};
use rekall_core::{in_read, in_write, Ctx, Tx};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::shared::require_by_id;
use crate::component::{ProjectComponentOrderCommand, ProjectComponentCommand};

/// The text of a component about to be added, already held to the rules.
struct NewComponent {
    name: String,
    folder: String,
    summary: String,
    description: String,
}

#[derive(Clone)]
pub struct ProjectComponentCatalogService {
    ctx: Ctx,
}

impl ProjectComponentCatalogService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn list(&self, project_id: Id) -> Result<Vec<ProjectComponentView>> {
        in_read!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            let rows = repo::project_component::list_of_project(tx.db(), project_id).await?;
            Ok::<_, RekallError>(rows.iter().map(ProjectComponentView::of).collect())
        })
    }

    pub async fn create(&self, project_id: Id, command: ProjectComponentCommand) -> Result<ProjectComponentView> {
        in_write!(&self.ctx, |tx| self.create_in(&mut tx, project_id, command).await)
    }

    pub async fn create_in(&self, tx: &mut Tx, project_id: Id, command: ProjectComponentCommand) -> Result<ProjectComponentView> {
        repo::project::require(tx.db(), project_id).await?;
        let folder = rules::folder(command.folder.as_deref())?;
        let name = command.name.as_deref().filter(|name| !jstr::is_blank(name)).map_or_else(|| folder_name(&folder), |name| jstr::strip(name).to_string());
        require_name_free(tx, project_id, &name, None).await?;
        let summary = command.summary.as_deref().map(|text| jstr::strip(text).to_string()).unwrap_or_default();
        let description = command.description.as_deref().map(|text| jstr::strip(text).to_string()).unwrap_or_default();
        self.insert_in(tx, Id::random(), project_id, NewComponent { name, folder, summary, description }).await
    }

    /// Brings back a removed component under the id it had, last in the list.
    pub async fn restore_in(&self, tx: &mut Tx, id: Id, project_id: Id, command: ProjectComponentCommand) -> Result<()> {
        let folder = rules::folder(command.folder.as_deref())?;
        let name = rules::name(command.name.as_deref())?;
        require_name_free(tx, project_id, &name, None).await?;
        let summary = command.summary.unwrap_or_default();
        let description = command.description.unwrap_or_default();
        self.insert_in(tx, id, project_id, NewComponent { name, folder, summary, description }).await?;
        Ok(())
    }

    /// A component for `folder`, named after it, unless one already has that folder. A name another
    /// component holds takes the first free number.
    pub async fn add_for_folder_in(&self, tx: &mut Tx, project_id: Id, folder: &str) -> Result<Option<ProjectComponentView>> {
        let folder = rules::folder(Some(folder))?;
        let existing = repo::project_component::list_of_project(tx.db(), project_id).await?;
        if existing.iter().any(|component| component.folder == folder) {
            return Ok(None);
        }
        let name = first_free_name(&folder_name(&folder), &existing);
        let added = NewComponent { name, folder, summary: String::new(), description: String::new() };
        Ok(Some(self.insert_in(tx, Id::random(), project_id, added).await?))
    }

    async fn insert_in(&self, tx: &mut Tx, id: Id, project_id: Id, added: NewComponent) -> Result<ProjectComponentView> {
        let NewComponent { name, folder, summary, description } = added;
        let existing = repo::project_component::list_of_project(tx.db(), project_id).await?;
        let now = self.ctx.now();
        let component = project_component::Model {
            id,
            project_id,
            name,
            folder,
            summary,
            description,
            position: existing.iter().map(|component| component.position + 1).max().unwrap_or(0),
            created_at: now,
            updated_at: now,
        };
        component.validate()?;
        component.clone().into_active_model().insert(tx.db()).await?;
        tx.publish(ComponentStreamEvent { project_id });
        Ok(ProjectComponentView::of(&component))
    }

    pub async fn update(&self, id: Id, command: ProjectComponentCommand) -> Result<ProjectComponentView> {
        in_write!(&self.ctx, |tx| self.update_in(&mut tx, id, command).await)
    }

    pub async fn update_in(&self, tx: &mut Tx, id: Id, command: ProjectComponentCommand) -> Result<ProjectComponentView> {
        let before = repo::project_component::require(tx.db(), id).await?;
        let mut component = before.clone();
        if let Some(name) = command.name.as_deref() {
            component.name = jstr::strip(name).to_string();
            require_name_free(tx, component.project_id, &component.name, Some(id)).await?;
        }
        if command.folder.is_some() {
            component.folder = rules::folder(command.folder.as_deref())?;
        }
        if let Some(summary) = command.summary.as_deref() {
            component.summary = jstr::strip(summary).to_string();
        }
        if let Some(description) = command.description.as_deref() {
            component.description = jstr::strip(description).to_string();
        }
        let component = repo::update_if_changed(tx.db(), &before, component, self.ctx.now()).await?;
        tx.publish(ComponentStreamEvent { project_id: component.project_id });
        Ok(ProjectComponentView::of(&component))
    }

    /// Positions follow `component_ids`, which has to name every component of the project once.
    pub async fn reorder(&self, project_id: Id, command: ProjectComponentOrderCommand) -> Result<Vec<ProjectComponentView>> {
        in_write!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            let components = repo::project_component::list_of_project(tx.db(), project_id).await?;
            let wanted: Vec<Id> = command
                .component_ids
                .clone()
                .unwrap_or_default()
                .iter()
                .map(|raw| raw.parse::<Id>().map_err(|_| RekallError::illegal(format!("'{raw}' is not a component id."))))
                .collect::<Result<_>>()?;
            let known: HashSet<Id> = components.iter().map(|component| component.id).collect();
            if wanted.len() != known.len() || wanted.iter().copied().collect::<HashSet<_>>() != known {
                return Err(RekallError::illegal("An order has to name every component of the project exactly once."));
            }
            let now = self.ctx.now();
            let mut ordered = Vec::with_capacity(components.len());
            for (position, id) in wanted.iter().enumerate() {
                let mut component = require_by_id(&components, *id, |component| component.id, "An order was checked against the project's components")?;
                if component.position != position as i32 {
                    component.position = position as i32;
                    component.updated_at = now;
                    component.clone().into_active_model().reset_all().update(tx.db()).await?;
                }
                ordered.push(ProjectComponentView::of(&component));
            }
            tx.publish(ComponentStreamEvent { project_id });
            Ok::<_, RekallError>(ordered)
        })
    }

    /// A person's delete: the component goes with the earlier states kept of it.
    pub async fn delete(&self, id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            self.delete_in(&mut tx, id).await?;
            repo::project_component::delete_history(tx.db(), id).await
        })
    }

    pub async fn delete_in(&self, tx: &mut Tx, id: Id) -> Result<()> {
        let component = repo::project_component::require(tx.db(), id).await?;
        project_component::Entity::delete_by_id(component.id).exec(tx.db()).await?;
        tx.publish(ComponentStreamEvent { project_id: component.project_id });
        Ok(())
    }
}

/// What the folder is called: its last path segment, the name a component starts with.
pub(crate) fn folder_name(folder: &str) -> String {
    folder.rsplit(['/', '\\']).find(|segment| !segment.is_empty()).unwrap_or(folder).to_string()
}

/// `wanted`, or the first of `wanted-2`, `wanted-3`... no component of the project is named, ignoring case.
fn first_free_name(wanted: &str, components: &[project_component::Model]) -> String {
    jstr::first_free_suffix(wanted, |name| components.iter().any(|component| jstr::equals_ignore_case(&component.name, name)))
}

async fn require_name_free(tx: &Tx, project_id: Id, name: &str, except: Option<Id>) -> Result<()> {
    if jstr::is_blank(name) {
        return Err(RekallError::illegal("A component needs a name."));
    }
    let components = repo::project_component::list_of_project(tx.db(), project_id).await?;
    match components.iter().find(|component| Some(component.id) != except && jstr::equals_ignore_case(&component.name, name)) {
        Some(existing) => Err(RekallError::conflict(format!("This project already has a component named '{}'.", existing.name))),
        None => Ok(()),
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/component/service/project_component_catalog_service_tests.rs"]
mod tests;
