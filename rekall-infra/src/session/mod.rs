//! What every kind of `claude` session manager shares: the marker of the work a session holds on
//! its task, the bus that announces every end, the loop that sweeps idle sessions, and what
//! starting one takes from the machine.

mod session_options;
mod ended_bus;
mod idle_sweep;
pub(crate) mod process_group;
mod session_hosts;
mod session_launcher;
mod work_marker;

pub use rekall_core::claude::{session_command_prompt, SessionProvider};
pub use session_options::SessionOptions;
pub use ended_bus::EndedBus;
pub use idle_sweep::spawn_idle_sweep;
pub use session_hosts::SessionHosts;
pub use session_launcher::{require_folder, SessionLauncher};
pub use work_marker::WorkMarker;
