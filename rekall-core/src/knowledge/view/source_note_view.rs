use rekall_store::document;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SourceNoteView {
    pub title: String,
    pub body_markdown: String,
}

impl SourceNoteView {
    pub fn of(row: &document::Model) -> Self {
        Self { title: row.title.clone(), body_markdown: row.body_markdown.clone() }
    }
}
