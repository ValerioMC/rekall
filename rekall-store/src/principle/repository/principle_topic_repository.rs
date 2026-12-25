use rekall_kernel::{Id, InternalFailure, RekallError};
use crate::principle_topic::{Column, Entity, Model};
use sea_orm::{ConnectionTrait, EntityTrait, QueryOrder};

pub async fn find_by_id(db: &impl ConnectionTrait, id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(id).one(db).await?)
}

/// A lookup that must exist: the topic, or a 404.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    find_by_id(db, id).await?.ok_or_else(|| RekallError::not_found("Principle topic", id))
}

pub async fn list_in_order(db: &impl ConnectionTrait) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().order_by_asc(Column::Position).order_by_asc(Column::CreatedAt).all(db).await?)
}

/// The last topic in order. There is always one, because the last cannot be deleted.
pub async fn last(db: &impl ConnectionTrait) -> Result<Model, RekallError> {
    list_in_order(db)
        .await?
        .pop()
        .ok_or_else(|| RekallError::internal(InternalFailure::Integrity, "No principle topic is left".to_string()))
}
