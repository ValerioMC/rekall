//! The changes proposed to a project's knowledge base, waiting for a person or decided, the tasks
//! already read into it, and the earlier states of its records.

pub mod entity;
pub mod enums;
pub mod repository;

mod snapshot;

pub use snapshot::{
    BlueprintSnapshot, ComponentSnapshot, CoordinateSnapshot, EntryVersion, KnowledgeSnapshot, PageSnapshot, PageVersion, SourceTasks,
    VersionSnapshot,
};
