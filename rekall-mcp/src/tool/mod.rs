//! What every tool shares: the `project:` / `task:` anchor parsing, the task or project the anchors
//! resolve to, the argument reader and the refusals a tool answers with.

mod anchor;
mod anchored_project;
mod anchored_task;
mod arguments;
mod project_or_task;
mod tool_failure;

pub use anchor::Anchor;
pub use anchored_project::AnchoredProject;
pub use anchored_task::AnchoredTask;
pub use arguments::Arguments;
pub use project_or_task::ProjectOrTask;
pub(crate) use tool_failure::{told, QUALIFY_WITH_PROJECT};
