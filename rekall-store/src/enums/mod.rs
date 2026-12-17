//! The enumerations, stored and written on the wire by their upper-case name.

#[macro_use]
mod string_enum;

mod advisory_severity;
mod connection_kind;
mod document_context_mode;
mod ecosystem;
mod exposure_verdict;
mod export_failure_kind;
mod export_format;
mod export_status;
mod feedback_kind;
mod feedback_state;
mod fix_scope;
mod mockup_review_state;
mod project_status;
mod run_queue_item_state;
mod run_queue_state;
mod session_kind;
mod session_provider;
mod task_kind;
mod task_status;
mod task_step_state;
mod walkthrough_note_author;
mod wrapup_author;

pub use advisory_severity::AdvisorySeverity;
pub use connection_kind::ConnectionKind;
pub use document_context_mode::DocumentContextMode;
pub use ecosystem::Ecosystem;
pub use exposure_verdict::ExposureVerdict;
pub use export_failure_kind::ExportFailureKind;
pub use export_format::ExportFormat;
pub use export_status::ExportStatus;
pub use feedback_kind::FeedbackKind;
pub use feedback_state::FeedbackState;
pub use fix_scope::FixScope;
pub use mockup_review_state::MockupReviewState;
pub use project_status::ProjectStatus;
pub use run_queue_item_state::RunQueueItemState;
pub use run_queue_state::RunQueueState;
pub use session_kind::SessionKind;
pub use session_provider::SessionProvider;
pub use task_kind::TaskKind;
pub use task_status::TaskStatus;
pub use task_step_state::TaskStepState;
pub use walkthrough_note_author::WalkthroughNoteAuthor;
pub use wrapup_author::WrapupAuthor;
