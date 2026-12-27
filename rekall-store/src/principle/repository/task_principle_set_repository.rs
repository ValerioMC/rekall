use crate::task_principle_set::{Column, Entity, Model};
use rekall_kernel::{Id, RekallError};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder};

pub async fn list_all(db: &impl ConnectionTrait) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().order_by_asc(Column::CreatedAt).order_by_asc(Column::Id).all(db).await?)
}

pub async fn list_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::TaskId.eq(task_id)).order_by_asc(Column::CreatedAt).order_by_asc(Column::Id).all(db).await?)
}

pub async fn replace(db: &impl ConnectionTrait, task_id: Id, step_id: Option<Id>, rows: Vec<Model>) -> Result<(), RekallError> {
    let scope = match step_id {
        Some(step_id) => Column::StepId.eq(step_id),
        None => Column::StepId.is_null(),
    };
    Entity::delete_many().filter(Column::TaskId.eq(task_id)).filter(scope).exec(db).await?;
    add(db, rows).await
}

pub async fn add(db: &impl ConnectionTrait, rows: Vec<Model>) -> Result<(), RekallError> {
    for row in rows {
        Entity::insert(row.into_active_model()).exec(db).await?;
    }
    Ok(())
}

pub async fn delete_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<u64, RekallError> {
    Ok(Entity::delete_many().filter(Column::TaskId.eq(task_id)).exec(db).await?.rows_affected)
}
