//! What a person does to principles: writes, renames and deletes the shared sets and a project's
//! own, chooses which shared ones a project follows, and takes them to another Rekall as a file. A
//! session writes only through core.

mod command;
mod model;
mod rule;
mod service;
mod view;

#[cfg(test)]
#[path = "../../tests/unit/principle/fixtures.rs"]
mod fixtures;

pub use command::principle_choice_command::PrincipleChoiceCommand;
pub use command::principle_command::PrincipleCommand;
pub use command::principle_import_command::PrincipleImportCommand;
pub use command::principle_set_command::PrincipleSetCommand;
pub use command::principle_topic_command::PrincipleTopicCommand;
pub use model::principle_file::PrincipleFile;
pub use model::principle_file_own::PrincipleFileOwn;
pub use model::principle_file_principle::PrincipleFilePrinciple;
pub use model::principle_file_project::PrincipleFileProject;
pub use model::principle_file_source::PrincipleFileSource;
pub use model::principle_file_topic::PrincipleFileTopic;
pub use model::principle_file_use::PrincipleFileUse;
pub use service::principle_adoption_service::PrincipleAdoptionService;
pub use service::principle_export_service::PrincipleExportService;
pub use service::principle_import_service::PrincipleImportService;
pub use service::principle_service::PrincipleService;
pub use service::principle_set_service::PrincipleSetService;
pub use service::principle_topic_service::PrincipleTopicService;
pub use view::library_principle_view::LibraryPrincipleView;
pub use view::principle_file_download::PrincipleFileDownload;
pub use view::principle_import_entry_view::PrincipleImportEntryView;
pub use view::principle_import_held_view::PrincipleImportHeldView;
pub use view::principle_import_preview_view::PrincipleImportPreviewView;
pub use view::principle_import_source_view::PrincipleImportSourceView;
pub use view::principle_import_state::PrincipleImportState;
pub use view::principle_import_view::PrincipleImportView;
pub use view::principle_record_view::PrincipleRecordView;
pub use view::principle_set_view::PrincipleSetView;
pub use view::principle_topic_record_view::PrincipleTopicRecordView;
pub use view::principle_use_view::PrincipleUseView;
pub use view::project_principles_view::ProjectPrinciplesView;
