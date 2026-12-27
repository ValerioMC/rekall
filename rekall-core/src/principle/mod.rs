//! The rules on how code is written, grouped by where they come from. Sessions read them and
//! write one at a time; only the console deletes them or chooses which a project uses.

mod event;
mod model;
mod rule;
mod service;
mod view;

#[cfg(test)]
#[path = "../../tests/unit/principle/fixtures.rs"]
mod fixtures;

pub use event::principle_stream_event::PrincipleStreamEvent;
pub use model::named_set::NamedSet;
pub use model::principle_draft::PrincipleDraft;
pub use model::principle_home::PrincipleHome;
pub use model::principle_written::PrincipleWritten;
pub use model::principle_written_home::PrincipleWrittenHome;
pub use model::recognition::Recognition;
pub use rule::file_matching::sets_holding;
pub use rule::known_recognition::known_by_name;
pub use rule::recognition_rules::{require_recognition, stored_lines};
pub use rule::library_order::library_order;
pub use rule::loaded_sets::with_languages;
pub use rule::set_names::{followed_sets, names_to_choose_from, sets_named};
pub use rule::title_rules::{clashing, kept, kept_description};
pub use rule::topic_rules::in_topic_order;
pub use service::principle_authoring_service::PrincipleAuthoringService;
pub use service::principle_library_service::PrincipleLibraryService;
pub use service::project_principle_service::ProjectPrincipleService;
pub use view::principle_group_view::PrincipleGroupView;
pub use view::principle_origin::PrincipleOrigin;
pub use view::principle_topic_view::PrincipleTopicView;
pub use view::principle_view::PrincipleView;
pub use view::shared_principle_set_view::SharedPrincipleSetView;
