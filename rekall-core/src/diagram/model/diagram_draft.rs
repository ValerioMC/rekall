use rekall_kernel::Id;
use rekall_diagram::DiagramDocument;

/// A diagram to write. No `id` creates one; an `id` replaces that diagram's title, question and
/// sheets, and it has to stay on the same project. `commit_hash` is the commit its links were
/// checked at, none for a diagram written by hand.
#[derive(Clone, Debug)]
pub struct DiagramDraft {
    pub id: Option<Id>,
    pub project_id: Id,
    pub task_id: Option<Id>,
    pub title: String,
    pub question: String,
    pub document: DiagramDocument,
    pub commit_hash: Option<String>,
}
