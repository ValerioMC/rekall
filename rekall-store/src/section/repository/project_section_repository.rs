use rekall_kernel::{Id, RekallError};
use crate::project_section::{Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};

use super::section_context_repository;
use crate::knowledge::repository::knowledge_version_repository;
use crate::query_support::contains_ignore_case;

pub async fn find_by_id(db: &impl ConnectionTrait, id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(id).one(db).await?)
}

/// A lookup that must exist: the section, or a 404.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    find_by_id(db, id).await?.ok_or_else(|| RekallError::not_found("Section", id))
}

/// A project's sections in the order the console shows them: its contexts in their order, and
/// inside each the sections in theirs.
pub async fn list_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Model>, RekallError> {
    let contexts = section_context_repository::list_of_project(db, project_id).await?;
    let mut sections = Entity::find()
        .filter(Column::ProjectId.eq(project_id))
        .order_by_asc(Column::Position)
        .order_by_asc(Column::CreatedAt)
        .all(db)
        .await?;
    sections.sort_by_key(|section| contexts.iter().position(|context| context.id == section.context_id).unwrap_or(usize::MAX));
    Ok(sections)
}

/// Title or body holds the term literally, newest first.
pub async fn search(db: &impl ConnectionTrait, term: &str, limit: usize) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .order_by_desc(Column::UpdatedAt)
        .all(db)
        .await?
        .into_iter()
        .filter(|page| contains_ignore_case(&page.title, term) || contains_ignore_case(&page.body_markdown, term))
        .take(limit)
        .collect())
}

/// The sections one context holds, in their order.
pub async fn list_of_context(db: &impl ConnectionTrait, context_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::ContextId.eq(context_id))
        .order_by_asc(Column::Position)
        .order_by_asc(Column::CreatedAt)
        .all(db)
        .await?)
}

/// What a page a person deletes takes with it: the earlier states kept of it. A removal a person accepted keeps them.
pub async fn delete_history(db: &impl ConnectionTrait, id: Id) -> Result<(), RekallError> {
    knowledge_version_repository::delete_of_record(db, id).await
}
