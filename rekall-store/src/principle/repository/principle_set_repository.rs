use rekall_kernel::{Id, RekallError};
use crate::principle_set::{Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};

pub async fn find_by_id(db: &impl ConnectionTrait, id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(id).one(db).await?)
}

/// A lookup that must exist: the set, or a 404.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    find_by_id(db, id).await?.ok_or_else(|| RekallError::not_found("Principle set", id))
}

/// Every set, oldest first: the order the library shows them in.
pub async fn list_oldest_first(db: &impl ConnectionTrait) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().order_by_asc(Column::CreatedAt).order_by_asc(Column::Id).all(db).await?)
}

pub async fn list_frameworks_of(db: &impl ConnectionTrait, language_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::ParentId.eq(language_id))
        .order_by_asc(Column::CreatedAt)
        .order_by_asc(Column::Id)
        .all(db)
        .await?)
}

/// The sets a project adopts whole, in library order.
pub async fn list_adopted(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Model>, RekallError> {
    let adopted = crate::repository::project_principle_set::set_ids_of_project(db, project_id).await?;
    Ok(Entity::find()
        .filter(Column::Id.is_in(adopted))
        .order_by_asc(Column::CreatedAt)
        .order_by_asc(Column::Id)
        .all(db)
        .await?)
}
