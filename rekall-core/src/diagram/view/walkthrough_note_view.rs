use rekall_kernel::{Id, Instant};
use rekall_store::{walkthrough_note, WalkthroughNoteAuthor};
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WalkthroughNoteView {
    pub id: Id,
    pub diagram_id: Id,
    pub sheet: i32,
    pub message: String,
    pub author: WalkthroughNoteAuthor,
    pub question: Option<String>,
    pub body: String,
    pub created_at: Instant,
    pub updated_at: Instant,
}

impl WalkthroughNoteView {
    pub fn of(row: &walkthrough_note::Model) -> Self {
        Self {
            id: row.id,
            diagram_id: row.diagram_id,
            sheet: row.sheet,
            message: row.message.clone(),
            author: row.author,
            question: row.question.clone(),
            body: row.body.clone(),
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}
