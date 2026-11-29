//! The order the changes of one batch are applied in.

use rekall_store::{knowledge_change, KnowledgeAction, KnowledgeSubject};

/// Pages before the entries on them, then components and the blueprint; removals last, an entry's
/// before its page's.
pub(in crate::knowledge) fn rank(change: &knowledge_change::Model) -> u8 {
    match (change.action, change.subject) {
        (KnowledgeAction::Remove, KnowledgeSubject::Coordinate) => 3,
        (KnowledgeAction::Remove, KnowledgeSubject::Component | KnowledgeSubject::Blueprint) => 4,
        (KnowledgeAction::Remove, KnowledgeSubject::Page) => 5,
        (_, KnowledgeSubject::Page) => 0,
        (_, KnowledgeSubject::Coordinate) => 1,
        (_, KnowledgeSubject::Component | KnowledgeSubject::Blueprint) => 2,
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/rule/apply_order_tests.rs"]
mod tests;
