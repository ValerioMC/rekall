//! What a person does to principles: writes, renames and deletes the shared sets and a project's
//! own, and chooses which shared ones a project follows. A session writes only through core.

mod command;
mod service;
mod view;

#[cfg(test)]
#[path = "../../tests/unit/principle/fixtures.rs"]
mod fixtures;

pub use command::principle_choice_command::PrincipleChoiceCommand;
pub use command::principle_command::PrincipleCommand;
pub use command::principle_set_command::PrincipleSetCommand;
pub use command::principle_topic_command::PrincipleTopicCommand;
pub use service::principle_adoption_service::PrincipleAdoptionService;
pub use service::principle_service::PrincipleService;
pub use service::principle_set_service::PrincipleSetService;
pub use service::principle_topic_service::PrincipleTopicService;
pub use view::library_principle_view::LibraryPrincipleView;
pub use view::principle_record_view::PrincipleRecordView;
pub use view::principle_set_view::PrincipleSetView;
pub use view::principle_topic_record_view::PrincipleTopicRecordView;
pub use view::principle_use_view::PrincipleUseView;
pub use view::project_principles_view::ProjectPrinciplesView;
