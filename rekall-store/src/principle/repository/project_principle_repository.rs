use std::collections::BTreeSet;

use rekall_kernel::{Id, RekallError};
use crate::project_principle::{ActiveModel, Column, Entity, Model};
use crate::{principle, project};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter, QuerySelect};

pub async fn principle_ids_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Id>, RekallError> {
    Ok(Entity::find().select_only().column(Column::PrincipleId).filter(Column::ProjectId.eq(project_id)).into_tuple().all(db).await?)
}

/// The projects a shared principle reaches, through a pick or through its adopted set unless left
/// out there, each once.
pub async fn projects_using(db: &impl ConnectionTrait, principle: &principle::Model) -> Result<Vec<project::Model>, RekallError> {
    let mut ids: BTreeSet<Id> = projects_picking(db, principle.id).await?.into_iter().collect();
    if let Some(set_id) = principle.set_id {
        ids.extend(projects_adopting(db, set_id, principle.id).await?);
    }
    crate::repository::project::find_by_ids(db, ids.into_iter().collect()).await
}

/// Makes `principle_ids` the whole of what the project picks.
pub async fn replace_of_project(db: &impl ConnectionTrait, project_id: Id, principle_ids: &[Id]) -> Result<(), RekallError> {
    Entity::delete_many().filter(Column::ProjectId.eq(project_id)).exec(db).await?;
    let distinct: BTreeSet<Id> = principle_ids.iter().copied().collect();
    if distinct.is_empty() {
        return Ok(());
    }
    let rows = distinct.into_iter().map(|principle_id| IntoActiveModel::<ActiveModel>::into_active_model(Model { project_id, principle_id }));
    Entity::insert_many(rows).exec(db).await?;
    Ok(())
}

async fn projects_adopting(db: &impl ConnectionTrait, set_id: Id, principle_id: Id) -> Result<Vec<Id>, RekallError> {
    let excluding = crate::repository::project_principle_exclusion::project_ids_excluding(db, principle_id).await?;
    let adopting = crate::repository::project_principle_set::projects_using(db, set_id).await?;
    Ok(adopting.into_iter().map(|project| project.id).filter(|id| !excluding.contains(id)).collect())
}

async fn projects_picking(db: &impl ConnectionTrait, principle_id: Id) -> Result<Vec<Id>, RekallError> {
    Ok(Entity::find().select_only().column(Column::ProjectId).filter(Column::PrincipleId.eq(principle_id)).into_tuple().all(db).await?)
}
