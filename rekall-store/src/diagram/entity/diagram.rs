//! A stored diagram: what a session was asked, and the Mermaid sheets it answered with, kept as
//! the JSON document `rekall-diagram` reads. It belongs to a project, whose folder its source
//! paths are relative to, and remembers the task it was generated from while that task exists.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;

pub const TITLE_MAX_CHARACTERS: usize = 200;
pub const QUESTION_MAX_CHARACTERS: usize = 4000;
pub const KINDS_MAX_CHARACTERS: usize = 400;
pub const COMMIT_HASH_MAX_CHARACTERS: usize = 64;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "diagram")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub project_id: Id,
    pub task_id: Option<Id>,
    pub title: String,
    /// The request or context the graph answers, in the words it was asked in.
    pub question: String,
    /// Each sheet's Mermaid type, comma-separated in sheet order, so a list needs no document.
    pub kinds: String,
    /// Whether a sheet of the document plays as a walkthrough, so a list needs no document.
    pub walkthrough: bool,
    /// The project's `HEAD` when a session wrote it: the baseline its code links' drift is measured from.
    pub commit_hash: Option<String>,
    pub document_json: String,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "crate::project::Entity", from = "Column::ProjectId", to = "crate::project::Column::Id", on_delete = "Cascade")]
    Project,
    #[sea_orm(belongs_to = "crate::task::Entity", from = "Column::TaskId", to = "crate::task::Column::Id", on_delete = "SetNull")]
    Task,
}

impl Related<crate::project::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Project.def()
    }
}

impl Related<crate::task::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Task.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("Diagram")
            .not_blank("title", Some(&self.title))
            .max_length("title", Some(&self.title), TITLE_MAX_CHARACTERS)
            .max_length("question", Some(&self.question), QUESTION_MAX_CHARACTERS)
            .not_blank("kinds", Some(&self.kinds))
            .max_length("kinds", Some(&self.kinds), KINDS_MAX_CHARACTERS)
            .max_length("commitHash", self.commit_hash.as_deref(), COMMIT_HASH_MAX_CHARACTERS)
            .require(self.commit_hash.as_deref().is_none_or(is_hexadecimal), "commitHash must be a hexadecimal commit id")
            .not_blank("documentJson", Some(&self.document_json))
            .finish()
    }
}

fn is_hexadecimal(text: &str) -> bool {
    text.chars().all(|c| c.is_ascii_hexdigit())
}
