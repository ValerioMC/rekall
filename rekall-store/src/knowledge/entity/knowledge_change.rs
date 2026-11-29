//! One proposed add, rewrite or removal in a project's knowledge base. It keeps the record as it
//! was when proposed (`before`) and as it would be (`after`), so a person compares them and a
//! change whose record moved on can be told apart.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;
use crate::knowledge::enums::{KnowledgeAction, KnowledgeChangeState, KnowledgeSubject};
use crate::knowledge::{KnowledgeSnapshot, SourceTasks};

pub const REASON_MAX_CHARACTERS: usize = 1_000;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "knowledge_change")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub project_id: Id,
    pub subject: KnowledgeSubject,
    pub action: KnowledgeAction,
    /// What the change is about, by name: one pending change per subject and key, ignoring case.
    pub target_key: String,
    /// The record when proposed; none for an add.
    pub before_snapshot: Option<KnowledgeSnapshot>,
    /// The record as proposed; none for a removal.
    pub after_snapshot: Option<KnowledgeSnapshot>,
    pub reason: String,
    pub source_task_codes: SourceTasks,
    pub state: KnowledgeChangeState,
    pub created_at: Instant,
    pub updated_at: Instant,
    pub decided_at: Option<Instant>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "crate::project::Entity", from = "Column::ProjectId", to = "crate::project::Column::Id", on_delete = "Cascade")]
    Project,
}

impl Related<crate::project::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Project.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("KnowledgeChange")
            .not_blank("targetKey", Some(&self.target_key))
            .not_blank("reason", Some(&self.reason))
            .max_length("reason", Some(&self.reason), REASON_MAX_CHARACTERS)
            .finish()
    }
}
