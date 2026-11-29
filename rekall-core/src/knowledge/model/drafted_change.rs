use rekall_store::{KnowledgeAction, KnowledgeSnapshot, KnowledgeSubject};

/// An edit that passed the rules, with the record as it is and as it would be.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DraftedChange {
    pub subject: KnowledgeSubject,
    pub action: KnowledgeAction,
    pub target_key: String,
    pub before: Option<KnowledgeSnapshot>,
    pub after: Option<KnowledgeSnapshot>,
}
