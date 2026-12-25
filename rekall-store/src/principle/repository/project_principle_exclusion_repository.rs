use std::collections::BTreeSet;

use rekall_kernel::{Id, RekallError};
use crate::project_principle_exclusion::{ActiveModel, Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter, QuerySelect};

pub async fn principle_ids_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Id>, RekallError> {
    Ok(Entity::find().select_only().column(Column::PrincipleId).filter(Column::ProjectId.eq(project_id)).into_tuple().all(db).await?)
}

pub async fn project_ids_excluding(db: &impl ConnectionTrait, principle_id: Id) -> Result<Vec<Id>, RekallError> {
    Ok(Entity::find().select_only().column(Column::ProjectId).filter(Column::PrincipleId.eq(principle_id)).into_tuple().all(db).await?)
}

/// Makes `principle_ids` the whole of what the project leaves out.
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
