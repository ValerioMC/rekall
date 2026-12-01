//! What a person does with the changes proposed to a project's knowledge base: read them, accept or
//! reject them, compare or restore the earlier states of its records and see how far its tasks have
//! been read. Deciding is console-only, so no session can accept a change.

mod rule;
mod service;
mod support;
mod view;

#[cfg(test)]
#[path = "../../tests/unit/knowledge/support/world.rs"]
mod test_world;

pub use service::knowledge_change_service::KnowledgeChangeService;
pub use service::knowledge_coverage_service::KnowledgeCoverageService;
pub use service::knowledge_decision_service::KnowledgeDecisionService;
pub use service::knowledge_trial_service::KnowledgeTrialService;
pub use service::knowledge_version_service::KnowledgeVersionService;
pub use support::knowledge_writers::KnowledgeWriters;
pub use view::change_blocker::ChangeBlocker;
pub use view::knowledge_changes_view::KnowledgeChangesView;
pub use view::knowledge_version_view::KnowledgeVersionView;
pub use view::pending_change_view::PendingChangeView;
pub use view::pending_count_view::PendingCountView;
pub use view::settled_change_view::SettledChangeView;
pub use view::trial_view::TrialView;
