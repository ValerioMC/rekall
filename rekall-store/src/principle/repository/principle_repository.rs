use rekall_kernel::{Id, Instant, RekallError};
use crate::principle::{Column, Entity, Model};
use sea_orm::sea_query::Expr;
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, PaginatorTrait, QueryFilter, QueryOrder, Select};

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

pub async fn count_of_topic(db: &impl ConnectionTrait, topic_id: Id) -> Result<u64, RekallError> {
    Ok(Entity::find().filter(Column::TopicId.eq(topic_id)).count(db).await?)
}

/// Refiles every principle of one topic under another in one statement.
pub async fn move_to_topic(db: &impl ConnectionTrait, from: Id, to: Id, now: Instant) -> Result<(), RekallError> {
    Entity::update_many()
        .col_expr(Column::TopicId, Expr::value(to))
        .col_expr(Column::UpdatedAt, Expr::value(now))
        .filter(Column::TopicId.eq(from))
        .exec(db)
        .await?;
    Ok(())
}

fn oldest_first() -> Select<Entity> {
    Entity::find().order_by_asc(Column::CreatedAt).order_by_asc(Column::Id)
}
