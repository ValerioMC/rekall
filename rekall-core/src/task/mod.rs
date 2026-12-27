//! The one way a session creates a task or an epic: in a project it names, with a description and a
//! first checklist or flow, already open; and the one way it files a task under an epic. The console's task
//! service in rekall-console stays the only path that edits, reviews or deletes one, and the only one
//! that can create a task with real steps. A session may only replace a task's description, whole. Also the view another task's `[[task:label]]` names a task by.

mod event;
mod model;
mod service;
mod view;

pub use model::created::Created;
pub use model::description_replaced::DescriptionReplaced;
pub use model::epic_joined::EpicJoined;
pub use service::epic_membership_service::EpicMembershipService;
pub use service::task_authoring_service::TaskAuthoringService;
pub use service::task_description_service::TaskDescriptionService;
pub use service::task_principle_service::TaskPrincipleService;
pub use model::task_brief::TaskBrief;
pub use view::task_reference_view::TaskReferenceView;
pub use event::task_created_event::TaskCreatedEvent;
pub use event::task_deleted_event::TaskDeletedEvent;
pub use event::task_stream_event::TaskStreamEvent;
pub use rekall_store::TaskKind;
