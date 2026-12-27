//! What every tool shares: the `project:` / `task:` anchor parsing, the task or project the anchors
//! resolve to, the argument reader and the refusals a tool answers with.

mod anchor;
mod anchored_project;
mod anchored_task;
mod arguments;
mod entry_line;
mod project_or_task;
mod tool_failure;
mod waiting_write_text;

pub use anchor::Anchor;
pub use anchored_project::AnchoredProject;
pub use anchored_task::AnchoredTask;
pub use arguments::Arguments;
pub(crate) use entry_line::entry_line;
pub use project_or_task::ProjectOrTask;
pub(crate) use tool_failure::{told, told_with_conflict, QUALIFY_WITH_PROJECT};
pub(crate) use waiting_write_text::waiting_write_text;
