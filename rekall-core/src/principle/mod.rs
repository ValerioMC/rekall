//! The rules on how code is written that apply to a project, grouped by where they come from.
//! Sessions read them; only the console writes them.

mod event;
mod service;
mod view;

pub use event::principle_stream_event::PrincipleStreamEvent;
pub use service::project_principle_service::ProjectPrincipleService;
pub use view::principle_group_view::PrincipleGroupView;
pub use view::principle_origin::PrincipleOrigin;
pub use view::principle_view::PrincipleView;
