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

/// A lookup that must exist: the change, or a 404.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    Entity::find_by_id(id).one(db).await?.ok_or_else(|| RekallError::not_found("Change", id))
}

/// The changes of a project a person has decided, the latest first.
pub async fn list_settled_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::ProjectId.eq(project_id))
        .filter(Column::State.ne(KnowledgeChangeState::Pending))
        .order_by_desc(Column::DecidedAt)
        .order_by_desc(Column::CreatedAt)
        .all(db)
        .await?)
}

/// Every change still waiting, on every project.
pub async fn list_pending(db: &impl ConnectionTrait) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::State.eq(KnowledgeChangeState::Pending)).order_by_asc(Column::ProjectId).all(db).await?)
}

/// The changes one restructure proposed, the oldest first.
pub async fn list_of_run(db: &impl ConnectionTrait, run_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::RunId.eq(run_id)).order_by_asc(Column::CreatedAt).all(db).await?)
}
