//! The changes proposed to a project's knowledge base, waiting for a person or decided, and the
//! tasks already read into it.

pub mod entity;
pub mod enums;
pub mod repository;

mod snapshot;

pub use snapshot::{BlueprintSnapshot, ComponentSnapshot, CoordinateSnapshot, KnowledgeSnapshot, PageSnapshot, SourceTasks};
