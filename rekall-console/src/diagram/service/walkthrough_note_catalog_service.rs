//! What a person pins on a walkthrough's steps: added, edited and removed from the console. A
//! session's answer can be removed here but never rewritten, so it stays what the session said.

use rekall_core::diagram::{stored_document, walkthrough_note_text, WalkthroughNoteStreamEvent, WalkthroughNoteView, WalkthroughStep};
use rekall_core::{in_write, Ctx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{walkthrough_note, WalkthroughNoteAuthor};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::diagram::AddWalkthroughNote;

pub const NOTE_MAX_CHARACTERS: usize = 2000;

#[derive(Clone)]
pub struct WalkthroughNoteCatalogService {
    ctx: Ctx,
}

impl WalkthroughNoteCatalogService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn add(&self, diagram_id: Id, note: AddWalkthroughNote) -> Result<WalkthroughNoteView> {
        let body = walkthrough_note_text(&note.body, NOTE_MAX_CHARACTERS, "A note")?;
        in_write!(&self.ctx, |tx| {
            let diagram = repo::diagram::require(tx.db(), diagram_id).await?;
            let document = stored_document(&diagram)?;
            let step = WalkthroughStep::in_document(&document, note.sheet, &note.message)?;
            let row = walkthrough_note::Model::new(diagram.id, step.sheet_column(), step.key(), WalkthroughNoteAuthor::Person, None, body, self.ctx.now());
            row.validate()?;
            row.clone().into_active_model().insert(tx.db()).await?;
            tx.publish(WalkthroughNoteStreamEvent { diagram_id: diagram.id });
            Ok::<_, RekallError>(WalkthroughNoteView::of(&row))
        })
    }

    pub async fn edit(&self, diagram_id: Id, note_id: Id, body: &str) -> Result<WalkthroughNoteView> {
        let body = walkthrough_note_text(body, NOTE_MAX_CHARACTERS, "A note")?;
        in_write!(&self.ctx, |tx| {
            let before = require_on_diagram(tx.db(), diagram_id, note_id).await?;
            if before.author == WalkthroughNoteAuthor::Session {
                return Err(RekallError::conflict("A session's answer is kept as it was given: remove it instead of editing it."));
            }
            let saved = repo::update_if_changed(tx.db(), &before, walkthrough_note::Model { body, ..before.clone() }, self.ctx.now()).await?;
            tx.publish(WalkthroughNoteStreamEvent { diagram_id });
            Ok::<_, RekallError>(WalkthroughNoteView::of(&saved))
        })
    }

    pub async fn remove(&self, diagram_id: Id, note_id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            require_on_diagram(tx.db(), diagram_id, note_id).await?;
            walkthrough_note::Entity::delete_by_id(note_id).exec(tx.db()).await?;
            tx.publish(WalkthroughNoteStreamEvent { diagram_id });
            Ok::<_, RekallError>(())
        })
    }
}

async fn require_on_diagram(db: &impl sea_orm::ConnectionTrait, diagram_id: Id, note_id: Id) -> Result<walkthrough_note::Model> {
    let note = repo::walkthrough_note::require(db, note_id).await?;
    if note.diagram_id != diagram_id {
        return Err(RekallError::not_found("WalkthroughNote", note_id));
    }
    Ok(note)
}

#[cfg(test)]
#[path = "../../../tests/unit/diagram/service/walkthrough_note_catalog_service_tests.rs"]
mod tests;
