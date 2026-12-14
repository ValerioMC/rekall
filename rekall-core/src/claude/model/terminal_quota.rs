use rekall_kernel::{Id, Instant};
use rekall_store::SessionProvider;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TerminalQuota {
    pub terminal_id: Id,
    pub provider: SessionProvider,
    pub resets_at: Option<Instant>,
}
