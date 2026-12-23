use std::collections::BTreeSet;

use rekall_kernel::{Id, RekallError};
use crate::project;
use crate::project_principle_set::{ActiveModel, Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter, QuerySelect};

pub async fn set_ids_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Id>, RekallError> {
    Ok(Entity::find().select_only().column(Column::SetId).filter(Column::ProjectId.eq(project_id)).into_tuple().all(db).await?)
}

/// The projects that adopt a set whole.
pub async fn projects_using(db: &impl ConnectionTrait, set_id: Id) -> Result<Vec<project::Model>, RekallError> {
    let ids = Entity::find().select_only().column(Column::ProjectId).filter(Column::SetId.eq(set_id)).into_tuple().all(db).await?;
    crate::repository::project::find_by_ids(db, ids).await
}

/// Makes `set_ids` the whole of what the project adopts.
pub async fn replace_of_project(db: &impl ConnectionTrait, project_id: Id, set_ids: &[Id]) -> Result<(), RekallError> {
    Entity::delete_many().filter(Column::ProjectId.eq(project_id)).exec(db).await?;
    let distinct: BTreeSet<Id> = set_ids.iter().copied().collect();
    if distinct.is_empty() {
        return Ok(());
    }
    let rows = distinct.into_iter().map(|set_id| IntoActiveModel::<ActiveModel>::into_active_model(Model { project_id, set_id }));
    Entity::insert_many(rows).exec(db).await?;
    Ok(())
}
