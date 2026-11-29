//! What a person does to a project's "Where to find it" entries: list them, add one, edit it or move
//! it to another page, delete it.

use rekall_core::section::rule::coordinate_rules;
use rekall_core::section::{CoordinateView, SectionStreamEvent};
use rekall_core::{in_read, in_write, Ctx, Tx};
use rekall_kernel::{jstr, Id, InternalFailure, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{project_section, section_coordinate};
use sea_orm::{ActiveModelTrait, ConnectionTrait, EntityTrait, IntoActiveModel};

use crate::section::CoordinateCommand;

#[derive(Clone)]
pub struct CoordinateService {
    ctx: Ctx,
}

impl CoordinateService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn list(&self, project_id: Id) -> Result<Vec<CoordinateView>> {
        in_read!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            let rows = repo::section_coordinate::list_of_project(tx.db(), project_id).await?;
            CoordinateView::of_rows(tx.db(), project_id, rows).await
        })
    }

    pub async fn create(&self, project_id: Id, command: CoordinateCommand) -> Result<CoordinateView> {
        in_write!(&self.ctx, |tx| self.create_in(&mut tx, project_id, command).await)
    }

    /// A new entry goes last on its page.
    pub async fn create_in(&self, tx: &mut Tx, project_id: Id, command: CoordinateCommand) -> Result<CoordinateView> {
        repo::project::require(tx.db(), project_id).await?;
        let page = page_of_project(tx.db(), project_id, command.section_id.as_deref()).await?;
        let now = self.ctx.now();
        let entry = section_coordinate::Model {
            id: Id::random(),
            project_id,
            section_id: page.id,
            name: coordinate_rules::name(command.name.as_deref())?,
            address: coordinate_rules::address(command.address.as_deref())?,
            environment: coordinate_rules::environment(command.environment.as_deref())?,
            note: coordinate_rules::note(command.note.as_deref())?,
            project_connection_id: connection_of(tx.db(), project_id, command.project_connection_id.as_deref()).await?,
            source_task_id: command.source_task_id,
            position: coordinate_rules::next_position(tx.db(), page.id).await?,
            created_at: now,
            updated_at: now,
        };
        require_free(tx.db(), &entry).await?;
        entry.validate()?;
        entry.clone().into_active_model().insert(tx.db()).await?;
        tx.publish(SectionStreamEvent { project_id });
        view_of(tx.db(), entry).await
    }

    pub async fn update(&self, id: Id, command: CoordinateCommand) -> Result<CoordinateView> {
        in_write!(&self.ctx, |tx| self.update_in(&mut tx, id, command).await)
    }

    pub async fn update_in(&self, tx: &mut Tx, id: Id, command: CoordinateCommand) -> Result<CoordinateView> {
        let before = repo::section_coordinate::require(tx.db(), id).await?;
        let after = edited(tx.db(), &before, &command).await?;
        if after.name != before.name || after.environment != before.environment {
            require_free(tx.db(), &after).await?;
        }
        if after != before {
            tx.publish(SectionStreamEvent { project_id: before.project_id });
        }
        let saved = repo::update_if_changed(tx.db(), &before, after, self.ctx.now()).await?;
        view_of(tx.db(), saved).await
    }

    /// Takes every entry off a page, for a restore that puts an earlier set back.
    pub async fn clear_page_in(&self, tx: &mut Tx, section_id: Id) -> Result<()> {
        for entry in repo::section_coordinate::list_of_section(tx.db(), section_id).await? {
            self.delete_in(tx, entry.id).await?;
        }
        Ok(())
    }

    pub async fn delete(&self, id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| self.delete_in(&mut tx, id).await)
    }

    pub async fn delete_in(&self, tx: &mut Tx, id: Id) -> Result<()> {
        let entry = repo::section_coordinate::require(tx.db(), id).await?;
        section_coordinate::Entity::delete_by_id(entry.id).exec(tx.db()).await?;
        tx.publish(SectionStreamEvent { project_id: entry.project_id });
        Ok(())
    }
}

/// `before` with every field the command carries applied. An entry moved to another page goes last
/// on it.
async fn edited(db: &impl ConnectionTrait, before: &section_coordinate::Model, command: &CoordinateCommand) -> Result<section_coordinate::Model> {
    let mut entry = before.clone();
    if command.section_id.is_some() {
        let page = page_of_project(db, before.project_id, command.section_id.as_deref()).await?;
        if page.id != before.section_id {
            entry.section_id = page.id;
            entry.position = coordinate_rules::next_position(db, page.id).await?;
        }
    }
    if command.name.is_some() {
        entry.name = coordinate_rules::name(command.name.as_deref())?;
    }
    if command.address.is_some() {
        entry.address = coordinate_rules::address(command.address.as_deref())?;
    }
    if command.environment.is_some() {
        entry.environment = coordinate_rules::environment(command.environment.as_deref())?;
    }
    if command.note.is_some() {
        entry.note = coordinate_rules::note(command.note.as_deref())?;
    }
    if command.project_connection_id.is_some() {
        entry.project_connection_id = connection_of(db, before.project_id, command.project_connection_id.as_deref()).await?;
    }
    Ok(entry)
}

async fn page_of_project(db: &impl ConnectionTrait, project_id: Id, raw: Option<&str>) -> Result<project_section::Model> {
    let raw = present(raw).ok_or_else(|| RekallError::illegal("An entry needs the page it sits on."))?;
    let page = repo::project_section::require(db, id_of(raw, "page")?).await?;
    if page.project_id != project_id {
        return Err(RekallError::illegal("That page belongs to another project."));
    }
    Ok(page)
}

async fn connection_of(db: &impl ConnectionTrait, project_id: Id, raw: Option<&str>) -> Result<Option<Id>> {
    let binding_id = present(raw).map(|raw| id_of(raw, "connection")).transpose()?;
    coordinate_rules::connection(db, project_id, binding_id).await
}

fn present(raw: Option<&str>) -> Option<&str> {
    raw.filter(|text| !jstr::is_blank(text)).map(jstr::strip)
}

fn id_of(raw: &str, what: &str) -> Result<Id> {
    raw.parse::<Id>().map_err(|_| RekallError::illegal(format!("'{raw}' is not a {what} id.")))
}

async fn require_free(db: &impl ConnectionTrait, entry: &section_coordinate::Model) -> Result<()> {
    match coordinate_rules::clashing(db, entry.project_id, &entry.name, &entry.environment, Some(entry.id)).await? {
        Some(existing) => Err(RekallError::conflict(format!(
            "This project already has an entry named {}.",
            coordinate_rules::called(&existing)
        ))),
        None => Ok(()),
    }
}

async fn view_of(db: &impl ConnectionTrait, entry: section_coordinate::Model) -> Result<CoordinateView> {
    CoordinateView::of_rows(db, entry.project_id, vec![entry])
        .await?
        .pop()
        .ok_or_else(|| RekallError::internal(InternalFailure::Integrity, "One entry reads as one view"))
}
