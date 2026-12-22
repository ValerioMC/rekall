//! Everything with a process, a file, a socket or an outbound HTTP call behind it. For Claude Code:
//! the `claude` TUI in a pseudo-terminal per task, reached through `PtyTerminals`; the
//! account's usage read for the meter; the worker that runs the queue one terminal at a time; the
//! transcripts read for the tokens each task and step cost; Claude Code's own home folder the
//! console edits. Around the catalog: which database to open (`bootstrap`), backups and restores,
//! restarting onto another database, the release check, the OS credential store, the probes that
//! check a stored credential, the Jira search and the advisory database. It serves no route: each
//! capability implements a port of `rekall-core`, and `rekall-app` injects it.

pub mod antigravity;
pub mod codex;
pub mod backup;
pub mod bootstrap;
pub mod chat;
pub mod check;
pub mod claude_models;
pub mod cli;
pub mod config;
pub mod confluence;
pub mod connection;
pub mod credentials;
pub mod installer;
pub mod jira;
pub mod login_shell;
pub(crate) mod outbound_http;
pub mod picture;
pub mod preview;
pub mod probes;
pub mod pty;
pub mod queue;
pub mod resources;
pub mod restart;
pub mod secret;
pub mod tracker;
pub mod session;
pub mod transcript;
pub mod usage;
pub mod version;
#[cfg(all(target_os = "macos", feature = "apple-dictation"))]
pub mod voice;
pub mod vulnerability;
pub mod worktree;

pub use config::ClaudeConfig;
