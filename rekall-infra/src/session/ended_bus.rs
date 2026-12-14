use rekall_core::claude::{TerminalEnded, TerminalQuota};
use rekall_kernel::Id;
use tokio::sync::broadcast;

const CAPACITY: usize = 256;

/// Announces every end of a session to whoever listens, the run queue among them.
pub struct EndedBus {
    sender: broadcast::Sender<TerminalEnded>,
    quota: broadcast::Sender<TerminalQuota>,
}

impl EndedBus {
    pub fn new() -> Self {
        let (sender, _) = broadcast::channel(CAPACITY);
        let (quota, _) = broadcast::channel(CAPACITY);
        Self { sender, quota }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<TerminalEnded> {
        self.sender.subscribe()
    }

    pub fn announce(&self, terminal_id: Id, task_id: Option<Id>) {
        self.announce_ended(TerminalEnded { terminal_id, task_id, quota: None });
    }

    pub fn announce_ended(&self, ended: TerminalEnded) {
        let _ = self.sender.send(ended);
    }

    pub fn subscribe_quota(&self) -> broadcast::Receiver<TerminalQuota> {
        self.quota.subscribe()
    }

    pub fn announce_quota(&self, quota: TerminalQuota) {
        let _ = self.quota.send(quota);
    }
}

impl Default for EndedBus {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
#[path = "../../tests/unit/session/ended_bus_tests.rs"]
mod tests;
