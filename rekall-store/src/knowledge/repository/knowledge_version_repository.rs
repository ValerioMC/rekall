use rekall_kernel::{Id, RekallError};
use crate::knowledge_version::{Column, Entity, Model, KEPT_PER_RECORD};
use sea_orm::{ActiveModelTrait, ColumnTrait, ConnectionTrait, EntityTrait, IntoActiveModel, QueryFilter, QueryOrder};

/// A lookup that must exist: the version, or a 404.
pub async fn require(db: &impl ConnectionTrait, id: Id) -> Result<Model, RekallError> {
    Entity::find_by_id(id).one(db).await?.ok_or_else(|| RekallError::not_found("Version", id))
}

pub async fn list_of_record_newest_first(db: &impl ConnectionTrait, record_id: Id) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::RecordId.eq(record_id)).order_by_desc(Column::Number).all(db).await?)
}

/// The version an accepted change replaced, if the record still keeps it.
pub async fn find_of_change(db: &impl ConnectionTrait, change_id: Id) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find().filter(Column::ChangeId.eq(change_id)).one(db).await?)
}

/// Every version the changes in `change_ids` replaced.
pub async fn list_of_changes(db: &impl ConnectionTrait, change_ids: Vec<Id>) -> Result<Vec<Model>, RekallError> {
    Ok(Entity::find().filter(Column::ChangeId.is_in(change_ids)).order_by_asc(Column::Number).all(db).await?)
}

/// Stores the next version of the record and drops the ones past `KEPT_PER_RECORD`.
pub async fn append(db: &impl ConnectionTrait, version: Model) -> Result<Model, RekallError> {
    let kept = list_of_record_newest_first(db, version.record_id).await?;
    let numbered = Model { number: kept.first().map_or(1, |latest| latest.number + 1), ..version };
    numbered.clone().into_active_model().insert(db).await?;
    for surplus in kept.into_iter().skip(KEPT_PER_RECORD - 1) {
        Entity::delete_by_id(surplus.id).exec(db).await?;
    }
    Ok(numbered)
}

pub async fn delete_of_record(db: &impl ConnectionTrait, record_id: Id) -> Result<(), RekallError> {
    Entity::delete_many().filter(Column::RecordId.eq(record_id)).exec(db).await?;
    Ok(())
}
