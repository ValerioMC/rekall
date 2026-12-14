use rekall_kernel::Instant;
use serde::Serialize;

use crate::claude::{Limit, UsageStatus};

/// What the console needs to draw the meter. `retry_at` is set whenever a wait is in force,
/// whatever the status: a last good reading served during one carries it too.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeUsageView {
    pub status: UsageStatus,
    pub limits: Vec<Limit>,
    pub fetched_at: Instant,
    pub retry_at: Option<Instant>,
    #[serde(skip)]
    pub verified: bool,
    #[serde(skip)]
    pub included_usage_is_hard_limit: bool,
}

impl ClaudeUsageView {
    pub fn ok(limits: Vec<Limit>, fetched_at: Instant) -> Self {
        Self { status: UsageStatus::Ok, limits, fetched_at, retry_at: None, verified: true, included_usage_is_hard_limit: false }
    }

    pub fn unauthenticated() -> Self {
        Self::unreadable(UsageStatus::Unauthenticated, None)
    }

    pub fn rate_limited(retry_at: Instant) -> Self {
        Self::unreadable(UsageStatus::RateLimited, Some(retry_at))
    }

    pub fn unavailable() -> Self {
        Self::unreadable(UsageStatus::Unavailable, None)
    }

    /// The same reading, marked as one that cannot be refreshed before `retry_at`.
    pub fn held_until(&self, retry_at: Instant) -> Self {
        Self { retry_at: Some(retry_at), verified: false, ..self.clone() }
    }

    fn unreadable(status: UsageStatus, retry_at: Option<Instant>) -> Self {
        Self { status, limits: Vec::new(), fetched_at: Instant::now(), retry_at, verified: false, included_usage_is_hard_limit: false }
    }
}
