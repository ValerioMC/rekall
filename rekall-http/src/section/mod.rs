//! A project's sections and their "Where to find it" entries.

mod controller;
mod request;
mod routes;

pub use request::coordinate_request::CoordinateRequest;
pub use request::project_section_request::ProjectSectionRequest;
pub use request::section_context_request::SectionContextRequest;
pub use request::section_layout_request::{ContextPlacementRequest, SectionLayoutRequest};
pub(crate) use routes::routes;
