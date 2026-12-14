//! A note on one step of a walkthrough: what a person pinned there, or a session's answer to the
//! question asked about it. `message` is the step's `#n` on sheet `sheet`; a reconcile that
//! renumbers the messages leaves the note where it was.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;
use crate::enums::WalkthroughNoteAuthor;

pub const MESSAGE_MAX_CHARACTERS: usize = 16;
pub const QUESTION_MAX_CHARACTERS: usize = 500;
pub const BODY_MAX_CHARACTERS: usize = 8000;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "walkthrough_note")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub diagram_id: Id,
    pub sheet: i32,
    pub message: String,
    pub author: WalkthroughNoteAuthor,
    /// What was asked about the step; only a session's answer has one.
    pub question: Option<String>,
    pub body: String,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "crate::diagram::Entity", from = "Column::DiagramId", to = "crate::diagram::Column::Id", on_delete = "Cascade")]
    Diagram,
}

impl Related<crate::diagram::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Diagram.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn new(diagram_id: Id, sheet: i32, message: String, author: WalkthroughNoteAuthor, question: Option<String>, body: String, now: Instant) -> Self {
        Self { id: Id::random(), diagram_id, sheet, message, author, question, body, created_at: now, updated_at: now }
    }

    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("WalkthroughNote")
            .not_blank("message", Some(&self.message))
            .max_length("message", Some(&self.message), MESSAGE_MAX_CHARACTERS)
            .max_length("question", self.question.as_deref(), QUESTION_MAX_CHARACTERS)
            .not_blank("body", Some(&self.body))
            .max_length("body", Some(&self.body), BODY_MAX_CHARACTERS)
            .require(self.sheet >= 0, "sheet must not be negative")
            .finish()
    }
}
