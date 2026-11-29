use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::sea_query::OnConflict;
use sea_orm::{ConnectionTrait, EntityTrait, IntoActiveModel};

use crate::knowledge_coverage::{Column, Entity, Model};

pub async fn find_of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(task_id).one(db).await?)
}

/// Marks the task read at `now`, whether or not it was read before.
pub async fn cover(db: &impl ConnectionTrait, task_id: Id, now: Instant) -> Result<(), RekallError> {
    let row = Model { task_id, covered_at: now };
    Entity::insert(row.into_active_model())
        .on_conflict(OnConflict::column(Column::TaskId).update_column(Column::CoveredAt).to_owned())
        .exec(db)
        .await?;
    Ok(())
}
