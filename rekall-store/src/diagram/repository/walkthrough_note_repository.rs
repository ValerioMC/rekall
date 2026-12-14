use rekall_kernel::{Id, RekallError};
use crate::walkthrough_note::{Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};

/// A diagram's notes in the order they were written.
pub async fn list_of_diagram(db: &impl ConnectionTrait, diagram_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::DiagramId.eq(diagram_id)).order_by_asc(Column::CreatedAt).order_by_asc(Column::Id).all(db).await?)
}

pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    Entity::find_by_id(id).one(db).await?.ok_or_else(|| RekallError::not_found("WalkthroughNote", id))
}
