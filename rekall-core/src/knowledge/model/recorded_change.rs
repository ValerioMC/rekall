use crate::knowledge::KnowledgeChangeView;

/// One change a call recorded, and whether it took the place of a waiting one.
#[derive(Clone, Debug)]
pub struct RecordedChange {
    pub change: KnowledgeChangeView,
    pub replaced: bool,
}
