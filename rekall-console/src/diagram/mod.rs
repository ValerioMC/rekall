//! Stored diagrams, the source excerpts their code links open, and the notes a person pins on a
//! walkthrough's steps.

mod command;
mod service;
mod view;

pub use command::add_walkthrough_note::AddWalkthroughNote;
pub use command::excerpt_scope::ExcerptScope;
pub use service::diagram_catalog_service::DiagramCatalogService;
pub use service::source_excerpt_service::SourceExcerptService;
pub use service::walkthrough_note_catalog_service::{WalkthroughNoteCatalogService, NOTE_MAX_CHARACTERS};
pub use view::source_excerpt_view::SourceExcerptView;
pub use view::source_line_view::SourceLineView;
