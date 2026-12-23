//! What a person does to principles: writes the shared sets and a project's own, and chooses
//! which shared ones a project follows. Console-only, so a session can write none of it.

mod command;
mod rule;
mod service;
mod view;

#[cfg(test)]
#[path = "../../tests/unit/principle/fixtures.rs"]
mod fixtures;

pub use command::principle_choice_command::PrincipleChoiceCommand;
pub use command::principle_command::PrincipleCommand;
pub use command::principle_set_command::PrincipleSetCommand;
pub use service::principle_adoption_service::PrincipleAdoptionService;
pub use service::principle_service::PrincipleService;
pub use service::principle_set_service::PrincipleSetService;
pub use view::library_principle_view::LibraryPrincipleView;
pub use view::principle_record_view::PrincipleRecordView;
pub use view::principle_set_view::PrincipleSetView;
pub use view::principle_use_view::PrincipleUseView;
pub use view::project_principles_view::ProjectPrinciplesView;
