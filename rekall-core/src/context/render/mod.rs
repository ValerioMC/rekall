//! One file per section of the context a session reads; each adds its `render_*` methods to
//! `ContextRenderer`, which only composes them.

pub(super) mod text;
mod skills;
mod developer;
mod wrapup;
mod commits;
mod description;
mod connections;
mod components;
mod pages;
mod principles;
mod documents;
mod deviations;
mod diagrams;
mod decisions;
mod thread;
pub(super) mod flow;
mod mockup;
mod steps;
mod pictures;
