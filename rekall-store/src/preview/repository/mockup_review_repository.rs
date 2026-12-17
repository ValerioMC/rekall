use rekall_kernel::{Id, RekallError};
use sea_orm::{ActiveModelTrait, ConnectionTrait, EntityTrait, IntoActiveModel, Set};

use crate::mockup_review::{ActiveModel, Entity, Model};

pub async fn find_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(task_id).one(db).await?)
}

/// Inserts or replaces the task's mockup review row.
pub async fn upsert(db: &impl ConnectionTrait, review: Model) -> Result<Model, RekallError> {
    match find_of_task(db, review.task_id).await? {
        Some(_) => Ok(ActiveModel {
            task_id: Set(review.task_id),
            state: Set(review.state),
            step_id: Set(review.step_id),
            revision: Set(review.revision),
            approved_path: Set(review.approved_path),
            updated_at: Set(review.updated_at),
        }
        .update(db)
        .await?),
        None => Ok(review.into_active_model().insert(db).await?),
    }
}
