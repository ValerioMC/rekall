use rekall_kernel::{Id, RekallError};
use crate::task_step::{Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};

use crate::repository::contains_ignore_case;

pub async fn find_by_id(db: &impl ConnectionTrait, id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(id).one(db).await?)
}

/// The step by id, or `NotFound` when there is none.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    find_by_id(db, id).await?.ok_or_else(|| RekallError::not_found("Step", id))
}

pub async fn list_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::TaskId.eq(task_id))
        .order_by_asc(Column::Position)
        .all(db)
        .await?)
}

pub async fn list_all_in_order(db: &impl ConnectionTrait) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .order_by_asc(Column::TaskId)
        .order_by_asc(Column::Position)
        .all(db)
        .await?)
}

/// `search`: steps whose title, guide or detail holds the (escaped, literal) term, newest first.
pub async fn search(db: &impl ConnectionTrait, term: &str, limit: usize) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .order_by_desc(Column::UpdatedAt)
        .all(db)
        .await?
        .into_iter()
        .filter(|s| {
            contains_ignore_case(&s.title, term)
                || s.guide_markdown.as_deref().is_some_and(|g| contains_ignore_case(g, term))
                || s.body_markdown.as_deref().is_some_and(|b| contains_ignore_case(b, term))
        })
        .take(limit)
        .collect())
}

/// Deletes every step of the task; its routes, visits, snapshots and check results go with them.
pub async fn delete_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<u64, RekallError> {
    Ok(Entity::delete_many().filter(Column::TaskId.eq(task_id)).exec(db).await?.rows_affected)
}
