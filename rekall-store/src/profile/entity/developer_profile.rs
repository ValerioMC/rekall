//! The developer's background, the stack they know, what they are learning and how they want things
//! explained. One row, absent until a person first saves it.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;

pub const ROLE_MAX_CHARACTERS: usize = 200;
pub const SECTION_MAX_CHARACTERS: usize = 2_000;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "developer_profile")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub role: String,
    pub familiar_with: String,
    /// The areas the developer wants unpacked more closely.
    pub learning: String,
    pub preferences: String,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("DeveloperProfile")
            .max_length("role", Some(&self.role), ROLE_MAX_CHARACTERS)
            .max_length("familiarWith", Some(&self.familiar_with), SECTION_MAX_CHARACTERS)
            .max_length("learning", Some(&self.learning), SECTION_MAX_CHARACTERS)
            .max_length("preferences", Some(&self.preferences), SECTION_MAX_CHARACTERS)
            .finish()
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/profile/entity/developer_profile_tests.rs"]
mod tests;
