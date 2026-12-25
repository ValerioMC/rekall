//! One rule on how code is written. It belongs to a shared set or to one project, never to both,
//! and every context of a project that uses it carries its text whole.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;

pub const TITLE_MAX_CHARACTERS: usize = 200;
/// The length up to which a context shows a text whole, so a stored principle is never cut.
pub const BODY_MAX_CHARACTERS: usize = 20_000;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "principle")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub set_id: Option<Id>,
    pub project_id: Option<Id>,
    pub topic_id: Id,
    pub title: String,
    pub body_markdown: String,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "crate::principle_set::Entity", from = "Column::SetId", to = "crate::principle_set::Column::Id", on_delete = "Cascade")]
    Set,
    #[sea_orm(belongs_to = "crate::project::Entity", from = "Column::ProjectId", to = "crate::project::Column::Id", on_delete = "Cascade")]
    Project,
    #[sea_orm(belongs_to = "crate::principle_topic::Entity", from = "Column::TopicId", to = "crate::principle_topic::Column::Id")]
    Topic,
}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("Principle")
            .not_blank("title", Some(&self.title))
            .max_length("title", Some(&self.title), TITLE_MAX_CHARACTERS)
            .max_length("bodyMarkdown", Some(&self.body_markdown), BODY_MAX_CHARACTERS)
            .finish()
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/entity/principle_tests.rs"]
mod tests;
