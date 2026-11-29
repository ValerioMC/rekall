use rekall_kernel::{Id, RekallError};
use crate::section_coordinate::{Column, Entity, Model};
use sea_orm::{ColumnTrait, ConnectionTrait, EntityTrait, QueryFilter, QueryOrder};

use super::project_section_repository;
use crate::query_support::contains_ignore_case;

pub async fn find_by_id(db: &impl ConnectionTrait, id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find_by_id(id).one(db).await?)
}

/// A lookup that must exist: the entry, or a 404.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    find_by_id(db, id).await?.ok_or_else(|| RekallError::not_found("Entry", id))
}

/// A project's entries in the order the console shows them: page by page, then each page's own order.
pub async fn list_of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<Model>, RekallError> {
    let pages = project_section_repository::list_of_project(db, project_id).await?;
    let mut entries = Entity::find()
        .filter(Column::ProjectId.eq(project_id))
        .order_by_asc(Column::Position)
        .order_by_asc(Column::CreatedAt)
        .all(db)
        .await?;
    entries.sort_by_key(|entry| pages.iter().position(|page| page.id == entry.section_id).unwrap_or(usize::MAX));
    Ok(entries)
}

/// Name, address, note or environment holds the term literally, newest first.
pub async fn search(db: &impl ConnectionTrait, term: &str, limit: usize) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .order_by_desc(Column::UpdatedAt)
        .all(db)
        .await?
        .into_iter()
        .filter(|entry| {
            [&entry.name, &entry.address, &entry.note, &entry.environment].into_iter().any(|text| contains_ignore_case(text, term))
        })
        .take(limit)
        .collect())
}

/// The entries one page holds, in their order.
pub async fn list_of_section(db: &impl ConnectionTrait, section_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find()
        .filter(Column::SectionId.eq(section_id))
        .order_by_asc(Column::Position)
        .order_by_asc(Column::CreatedAt)
        .all(db)
        .await?)
}
