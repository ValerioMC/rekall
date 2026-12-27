//! What Rekall does at read time: resolve anchors, walk the associations in one read-only
//! transaction into a materialised tree of `ContextRecord`s, and render that tree as the markdown
//! a session reads. The renderer is also what the console measures a task's context with, so the
//! size shown is the length of what a session receives.

mod model;
mod render;
mod rule;
mod service;
mod view;

pub use view::context_commit_view::ContextCommitView;
pub use view::context_diagram_view::ContextDiagramView;
pub use model::context_record::ContextRecord;
pub use model::context_renderer::ContextRenderer;
pub use model::session_pictures::SessionPictures;
pub use render::text::{MAX_DIFF_CHARACTERS, MAX_DOCUMENT_CHARACTERS, REFERENCE_LINE_MAX};
pub use model::anchor_entity::AnchorEntity;
pub use model::carried_principles::CarriedPrinciples;
pub use model::named_by::NamedBy;
pub use model::named_principles::NamedPrinciples;
pub use model::naming_step::NamingStep;
pub use model::piece_kind::PieceKind;
pub use model::piece_reason::PieceReason;
pub use model::principle_piece::PrinciplePiece;
pub use model::principle_choice::PrincipleChoice;
pub use rule::principle_choice::choose_principles;
pub use model::session_purpose::SessionPurpose;
pub use service::context_service::ContextService;
pub use model::context_size::ContextSize;
pub use model::context_size_part::ContextSizePart;
pub use view::context_skill_view::{ContextSkillScope, ContextSkillView};
pub use service::context_size_service::{estimate_tokens, ContextSizeService, CHARACTERS_PER_TOKEN};
pub use view::document_view::DocumentView;
pub use view::step_connection_view::StepConnectionView;
