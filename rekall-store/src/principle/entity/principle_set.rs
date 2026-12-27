//! A named group of shared principles, which lives outside any project.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;

pub const GENERAL_NAME: &str = "General";
pub const NAME_MAX_CHARACTERS: usize = 200;
pub const DESCRIPTION_MAX_CHARACTERS: usize = 500;
pub const RECOGNITION_MAX_CHARACTERS: usize = 2_000;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "principle_set")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub parent_id: Option<Id>,
    pub name: String,
    pub description: Option<String>,
    pub general: bool,
    pub file_patterns: Option<String>,
    pub package_names: Option<String>,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "Entity", from = "Column::ParentId", to = "Column::Id")]
    Parent,
}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("PrincipleSet")
            .not_blank("name", Some(&self.name))
            .max_length("name", Some(&self.name), NAME_MAX_CHARACTERS)
            .max_length("description", self.description.as_deref(), DESCRIPTION_MAX_CHARACTERS)
            .max_length("filePatterns", self.file_patterns.as_deref(), RECOGNITION_MAX_CHARACTERS)
            .max_length("packageNames", self.package_names.as_deref(), RECOGNITION_MAX_CHARACTERS)
            .finish()
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/entity/principle_set_tests.rs"]
mod tests;
