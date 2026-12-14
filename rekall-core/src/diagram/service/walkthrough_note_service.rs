use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{walkthrough_note, WalkthroughNoteAuthor};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use crate::diagram::{walkthrough_note_text, WalkthroughAnswer, WalkthroughNoteStreamEvent, WalkthroughNoteView, WalkthroughStep};
use crate::{in_read, in_write, Ctx, Tx};

use super::diagram_service::stored_document;

pub const QUESTION_MAX_CHARACTERS: usize = 500;
pub const ANSWER_MAX_CHARACTERS: usize = 8000;

/// Reads the notes on a diagram's steps, and stores the answer a session gives about one. What a
/// person pins, edits or removes is the console's.
#[derive(Clone)]
pub struct WalkthroughNoteService {
    ctx: Ctx,
}

impl WalkthroughNoteService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn list(&self, diagram_id: Id) -> Result<Vec<WalkthroughNoteView>> {
        in_read!(&self.ctx, |tx| {
            repo::diagram::require(tx.db(), diagram_id).await?;
            let rows = repo::walkthrough_note::list_of_diagram(tx.db(), diagram_id).await?;
            Ok::<_, RekallError>(rows.iter().map(WalkthroughNoteView::of).collect())
        })
    }

    pub async fn answer(&self, answer: WalkthroughAnswer) -> Result<WalkthroughNoteView> {
        in_write!(&self.ctx, |tx| self.answer_in(&mut tx, &answer).await)
    }

    pub async fn answer_in(&self, tx: &mut Tx, answer: &WalkthroughAnswer) -> Result<WalkthroughNoteView> {
        let question = walkthrough_note_text(&answer.question, QUESTION_MAX_CHARACTERS, "A question")?;
        let body = walkthrough_note_text(&answer.answer, ANSWER_MAX_CHARACTERS, "An answer")?;
        let diagram = repo::diagram::require(tx.db(), answer.diagram_id).await?;
        let step = WalkthroughStep::in_document(&stored_document(&diagram)?, answer.sheet, &answer.message)?;
        let row = walkthrough_note::Model::new(diagram.id, step.sheet_column(), step.key(), WalkthroughNoteAuthor::Session, Some(question), body, self.ctx.now());
        row.validate()?;
        row.clone().into_active_model().insert(tx.db()).await?;
        tx.publish(WalkthroughNoteStreamEvent { diagram_id: diagram.id });
        Ok(WalkthroughNoteView::of(&row))
    }
}
