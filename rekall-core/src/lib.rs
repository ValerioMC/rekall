//! The business logic. Everything the console and the MCP tools can do to the data goes through
//! a service here. A public method opens its own transaction (`in_read!` / `in_write!`); its
//! `*_in` twin runs inside one a caller already holds, so two services can share one commit.
//!
//! A service records events on the transaction it runs in, and they reach the bus only once that
//! transaction commits. A write that rolls back announces nothing.

pub mod antigravity;
pub mod codex;
pub mod backup;
pub mod chat;
pub mod claude;
pub mod commit;
pub mod check;
pub mod component;
pub mod connection;
pub mod context;
pub mod context_fill;
pub mod decision;
pub mod dependency;
pub mod deviation;
pub mod diagram;
pub mod events;
pub mod feedback;
pub mod flow;
pub mod guard;
pub mod inventory;
pub mod knowledge;
pub mod note;
pub mod picture;
pub mod preview;
pub mod principle;
pub mod profile;
pub mod queue;
pub mod review;
pub mod search;
pub mod section;
pub mod settings;
pub mod skill;
pub mod step;
pub mod task;
pub mod telemetry;
pub mod timeentry;
pub mod token;
pub mod tx;
pub mod version;
pub mod voice;
pub mod vulnerability;
pub mod worktree;
pub mod wrapup;

mod ctx;
mod file_list;
mod load;
mod project_ref;
mod services;
mod text_rule;

pub use ctx::{system_clock, Clock, Ctx};
pub use events::{DomainEvent, EventBus, PublishedEvent, StreamEvent};
pub use file_list::named_uncommitted_files;
pub use project_ref::ProjectRef;
pub use services::Services;
pub use tx::Tx;
