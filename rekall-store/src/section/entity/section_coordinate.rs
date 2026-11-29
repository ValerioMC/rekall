//! A "Where to find it" entry of a project page: where a developer sees something, by name, as a
//! URL, command or path, in one environment. It may name the connection that reaches it and the task
//! that added it, and never holds a credential.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;

pub const NAME_MAX_CHARACTERS: usize = 200;
pub const ADDRESS_MAX_CHARACTERS: usize = 1_000;
pub const ENVIRONMENT_MAX_CHARACTERS: usize = 60;
pub const NOTE_MAX_CHARACTERS: usize = 500;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "section_coordinate")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub project_id: Id,
    pub section_id: Id,
    pub name: String,
    pub address: String,
    /// Empty when the entry belongs to no environment in particular.
    pub environment: String,
    pub note: String,
    pub project_connection_id: Option<Id>,
    pub source_task_id: Option<Id>,
    /// Zero-based place on its page; a new entry takes the next one.
    pub position: i32,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "crate::project::Entity", from = "Column::ProjectId", to = "crate::project::Column::Id", on_delete = "Cascade")]
    Project,
    #[sea_orm(belongs_to = "crate::project_section::Entity", from = "Column::SectionId", to = "crate::project_section::Column::Id", on_delete = "Cascade")]
    Section,
    #[sea_orm(
        belongs_to = "crate::project_connection::Entity",
        from = "Column::ProjectConnectionId",
        to = "crate::project_connection::Column::Id",
        on_delete = "SetNull"
    )]
    Connection,
    #[sea_orm(belongs_to = "crate::task::Entity", from = "Column::SourceTaskId", to = "crate::task::Column::Id", on_delete = "SetNull")]
    SourceTask,
}

impl Related<crate::project_section::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Section.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("SectionCoordinate")
            .not_blank("name", Some(&self.name))
            .max_length("name", Some(&self.name), NAME_MAX_CHARACTERS)
            .not_blank("address", Some(&self.address))
            .max_length("address", Some(&self.address), ADDRESS_MAX_CHARACTERS)
            .max_length("environment", Some(&self.environment), ENVIRONMENT_MAX_CHARACTERS)
            .max_length("note", Some(&self.note), NOTE_MAX_CHARACTERS)
            .finish()
    }
}
