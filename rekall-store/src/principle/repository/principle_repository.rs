use rekall_kernel::{Id, RekallError};
use crate::principle::{Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder, Select};

pub async fn find_by_id(db: &impl ConnectionTrait, id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(id).one(db).await?)
}

/// A lookup that must exist: the principle, or a 404.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    find_by_id(db, id).await?.ok_or_else(|| RekallError::not_found("Principle", id))
}

/// The principles of a shared set, oldest first.
pub async fn list_of_set(db: &impl ConnectionTrait, set_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(oldest_first().filter(Column::SetId.eq(set_id)).all(db).await?)
}

/// The principles a project has of its own, oldest first.
pub async fn list_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(oldest_first().filter(Column::ProjectId.eq(project_id)).all(db).await?)
}

/// The shared principles a project picked one by one, oldest first.
pub async fn list_picked(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Model>, RekallError> {
    let picked = crate::repository::project_principle::principle_ids_of_project(db, project_id).await?;
    Ok(oldest_first().filter(Column::Id.is_in(picked)).all(db).await?)
}

fn oldest_first() -> Select<Entity> {
    Entity::find().order_by_asc(Column::CreatedAt).order_by_asc(Column::Id)
}
