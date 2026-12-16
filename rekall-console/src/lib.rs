//! The services only the console calls, one folder per domain. A service takes a command and
//! returns a view, both defined beside it; the HTTP layer maps its requests and responses onto them.

pub mod antigravity;
pub mod codex;
pub mod adherence;
pub mod backup;
pub mod catalog;
pub mod chat;
pub mod claude;
pub mod check;
pub mod component;
pub mod connection;
pub mod decision;
pub mod dependency;
pub mod deviation;
pub mod diagram;
pub mod export;
pub mod feedback;
pub mod filesystem;
pub mod graph;
pub mod guard;
pub mod knowledge;
pub mod note;
pub mod picture;
pub mod preview;
pub mod queue;
pub mod quick;
pub mod section;
pub mod settings;
pub mod shared;
pub mod skill;
pub mod tag;
pub mod terminal;
pub mod version;
pub mod vulnerability;
pub mod workingset;
pub mod worktree;
