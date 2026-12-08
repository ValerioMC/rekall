use rekall_kernel::Id;

use crate::diagram::DiagramDriftView;

/// A diagram loaded by its `diagram:` anchor, for a session that rewrites it in place: the stored
/// document whole, and the drift of its code links, which the loader adds after its transaction.
#[derive(Clone, Debug)]
pub struct ContextDiagramView {
    pub id: Id,
    pub walkthrough: bool,
    pub explanation_missing: bool,
    pub document_json: String,
    pub drift: Option<DiagramDriftView>,
}
