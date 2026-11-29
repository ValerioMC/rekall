//! The state of a page, a component or a blueprint that an accepted change or a restore replaced.
//! It is told apart by the record's id, which outlives a removed record so it can be brought back.

use rekall_kernel::{Id, Instant};
use sea_orm::entity::prelude::*;

use crate::knowledge::enums::KnowledgeSubject;
use crate::knowledge::{SourceTasks, VersionSnapshot};

pub const KEPT_PER_RECORD: usize = 5;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "knowledge_version")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub project_id: Id,
    /// `Page`, `Component` or `Blueprint`: an entry is part of its page's version.
    pub subject: KnowledgeSubject,
    /// The id of the page or component; the project's own for its blueprint.
    pub record_id: Id,
    /// One past the record's latest, so the order holds within one instant.
    pub number: i32,
    pub snapshot: VersionSnapshot,
    /// Why the state was replaced.
    pub reason: String,
    pub source_task_codes: SourceTasks,
    /// The accepted change that replaced it, none for a restore.
    pub change_id: Option<Id>,
    pub created_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "crate::project::Entity", from = "Column::ProjectId", to = "crate::project::Column::Id", on_delete = "Cascade")]
    Project,
    #[sea_orm(belongs_to = "crate::knowledge_change::Entity", from = "Column::ChangeId", to = "crate::knowledge_change::Column::Id", on_delete = "SetNull")]
    Change,
}

impl Related<crate::project::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Project.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
