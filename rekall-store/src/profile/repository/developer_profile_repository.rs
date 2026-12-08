use rekall_kernel::RekallError;
use crate::developer_profile::{Entity, Model};
use sea_orm::{ActiveModelTrait, ConnectionTrait, EntityTrait, IntoActiveModel};

/// The one profile row, none until a person first saves it.
pub async fn find_current(db: &impl ConnectionTrait) -> Result<Option<Model>, RekallError> {
    Ok(Entity::find().one(db).await?)
}

pub async fn insert(db: &impl ConnectionTrait, profile: Model) -> Result<Model, RekallError> {
    profile.validate()?;
    Ok(profile.into_active_model().insert(db).await?)
}
