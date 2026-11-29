use rekall_kernel::{Id, RekallError};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};

use crate::knowledge::enums::KnowledgeChangeState;
use crate::knowledge_change::{Column, Entity, Model};

/// The changes of a project still waiting for a person, the oldest first.
pub async fn list_pending_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::ProjectId.eq(project_id))
        .filter(Column::State.eq(KnowledgeChangeState::Pending))
        .order_by_asc(Column::CreatedAt)
        .all(db)
        .await?)
}
