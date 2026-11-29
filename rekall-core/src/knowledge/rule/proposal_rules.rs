//! What holds for every proposed change, whatever record it is about.

use rekall_kernel::{RekallError, Result};
use rekall_store::knowledge_change::REASON_MAX_CHARACTERS;
use rekall_store::project;
use sea_orm::ConnectionTrait;

use super::{blueprint_change_rules, component_change_rules, coordinate_change_rules, page_change_rules};
use crate::knowledge::{DraftedChange, ProposedEdit};
use crate::text_rule;

/// Why the change is wanted, which a person reads before deciding.
pub fn reason(reason: Option<&str>) -> Result<String> {
    let reason = text_rule::present(reason).ok_or_else(|| RekallError::illegal("A change needs a reason: why the knowledge base should take it."))?;
    text_rule::within(reason, REASON_MAX_CHARACTERS, |length| {
        format!("A reason is capped at {REASON_MAX_CHARACTERS} characters and this one is {length}.")
    })
}

/// The edit held to the rules of its record, against the project as it is now.
pub async fn drafted(db: &impl ConnectionTrait, project: &project::Model, edit: &ProposedEdit) -> Result<DraftedChange> {
    match edit {
        ProposedEdit::Page(edit) => page_change_rules::drafted(db, project.id, edit).await,
        ProposedEdit::Coordinate(edit) => coordinate_change_rules::drafted(db, project.id, edit).await,
        ProposedEdit::Blueprint(edit) => blueprint_change_rules::drafted(project, edit),
        ProposedEdit::Component(edit) => component_change_rules::drafted(db, project, edit).await,
    }
}
