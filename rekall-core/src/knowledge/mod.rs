//! The changes proposed to a project's knowledge base: its pages, their Where to find it entries,
//! its blueprint and its components. `KnowledgeSourceService` reads what a writer works from;
//! `KnowledgeProposalService` checks a writer's changes against the records as they are and keeps
//! them for a person; neither writes a record. `SessionKnowledgeWriteService` gates direct writes.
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
pub use model::page_discussion_target::PageDiscussionTarget;
pub use model::page_edit::PageEdit;
pub use model::project_coverage::ProjectCoverage;
pub use model::proposed_change::ProposedChange;
pub use model::proposed_edit::ProposedEdit;
pub use model::recorded_change::RecordedChange;
pub use model::replacement::Replacement;
pub use model::session_write::SessionWrite;
pub use model::waiting_write::WaitingWrite;
pub use service::knowledge_page_discussion_service::KnowledgePageDiscussionService;
pub use service::knowledge_proposal_service::KnowledgeProposalService;
pub use service::knowledge_source_service::KnowledgeSourceService;
pub use service::session_knowledge_write_service::SessionKnowledgeWriteService;
pub use view::due_task_view::DueTaskView;
pub use view::knowledge_base_view::KnowledgeBaseView;
pub use view::knowledge_change_view::KnowledgeChangeView;
pub use view::knowledge_coverage_view::KnowledgeCoverageView;
pub use view::page_discussion_view::PageDiscussionView;
pub use view::project_knowledge_view::ProjectKnowledgeView;
pub use view::source_commit_view::SourceCommitView;
pub use view::source_note_view::SourceNoteView;
pub use view::source_step_view::SourceStepView;
pub use view::task_knowledge_view::TaskKnowledgeView;
pub use view::task_sources_view::TaskSourcesView;
pub use rekall_store::{KnowledgeAction, KnowledgeChangeState, KnowledgeChangeStatus, KnowledgeSnapshot, KnowledgeSubject};
