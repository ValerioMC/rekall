use rekall_kernel::{Id, RekallError};
use crate::commit_reference::{Column, Entity, Model};
use sea_orm::{ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder};

pub async fn find_by_id(db: &impl ConnectionTrait, id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(id).one(db).await?)
}

pub async fn find_on_task(db: &impl ConnectionTrait, task_id: Id, hash: &str) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::TaskId.eq(task_id))
        .filter(Column::CommitHash.eq(hash))
        .all(db)
        .await?)
}

/// Every commit logged against the task, in context or not.
pub async fn list_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::TaskId.eq(task_id)).all(db).await?)
}

pub async fn list_of_step(db: &impl ConnectionTrait, step_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::StepId.eq(step_id)).all(db).await?)
}

pub async fn list_newest_first(db: &impl ConnectionTrait) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().order_by_desc(Column::CreatedAt).all(db).await?)
}

/// The rows a task hands to `rekall_context`, in the order they were logged.
pub async fn list_in_context_of_task(
    db: &impl ConnectionTrait,
    task_id: Id,
) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::TaskId.eq(task_id))
        .filter(Column::InContext.eq(true))
        .order_by_asc(Column::CreatedAt)
        .all(db)
        .await?)
}

/// Deletes every commit logged against the task; git keeps the commits.
pub async fn delete_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<u64, RekallError> {
    Ok(Entity::delete_many().filter(Column::TaskId.eq(task_id)).exec(db).await?.rows_affected)
}

/// Hands the commit to another task and detaches it from its step; every other field stays.
pub async fn move_to_task(db: &impl ConnectionTrait, reference: Model, task_id: Id) -> Result<Model, RekallError> {
    let moved = Model { task_id, step_id: None, ..reference };
    moved.clone().into_active_model().reset_all().update(db).await?;
    Ok(moved)
}
