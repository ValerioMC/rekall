//! The changes proposed to a project's knowledge base: its pages, their Where to find it entries,
//! its blueprint and its components. `KnowledgeProposalService` checks a writer's changes against
//! the records as they are and keeps them for a person; it writes no record of the knowledge base.
//! `rule` reads each record as it is now and keeps the versions of what gets replaced.

mod event;
mod model;
pub mod rule;
mod service;
mod view;

pub use event::knowledge_stream_event::KnowledgeStreamEvent;
pub use model::blueprint_edit::BlueprintEdit;
pub use model::component_edit::ComponentEdit;
pub use model::coordinate_edit::CoordinateEdit;
pub use model::drafted_change::DraftedChange;
pub use model::knowledge_proposal::KnowledgeProposal;
pub use model::knowledge_proposed::KnowledgeProposed;
pub use model::page_edit::PageEdit;
pub use model::proposed_change::ProposedChange;
pub use model::proposed_edit::ProposedEdit;
pub use model::recorded_change::RecordedChange;
pub use model::replacement::Replacement;
pub use service::knowledge_proposal_service::KnowledgeProposalService;
pub use view::knowledge_change_view::KnowledgeChangeView;
pub use rekall_store::{KnowledgeAction, KnowledgeChangeState, KnowledgeSubject};
