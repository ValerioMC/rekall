//! What a principle is about. One list serves every language, framework and project.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;

pub const NAME_MAX_CHARACTERS: usize = 80;
pub const HINT_MAX_CHARACTERS: usize = 200;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "principle_topic")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub name: String,
    pub hint: Option<String>,
    pub position: i32,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("PrincipleTopic")
            .not_blank("name", Some(&self.name))
            .max_length("name", Some(&self.name), NAME_MAX_CHARACTERS)
            .max_length("hint", self.hint.as_deref(), HINT_MAX_CHARACTERS)
            .finish()
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/entity/principle_topic_tests.rs"]
mod tests;
