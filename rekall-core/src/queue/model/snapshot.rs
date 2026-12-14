use rekall_kernel::Instant;
use rekall_store::{RunQueueState, SessionKind};

/// Settings and state as the runner reads them at a decision.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Snapshot {
    pub state: RunQueueState,
    pub start_at: Option<Instant>,
    pub hold_until: Option<Instant>,
    pub ceiling_percent: Option<i32>,
    pub auto_switch_provider: bool,
    pub skip_permissions: bool,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub session_kind: SessionKind,
    pub parallel_sessions: i32,
}
