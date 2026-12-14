use std::collections::BTreeMap;

use rekall_kernel::Instant;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(tag = "status", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CodexUsage {
    CliMissing,
    Unavailable,
    Ok {
        primary: Option<CodexUsageWindow>,
        secondary: Option<CodexUsageWindow>,
        #[serde(skip)]
        evidence: Box<CodexUsageEvidence>,
    },
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct CodexUsageEvidence {
    pub fetched_at: Option<Instant>,
    pub ordinary_usage_allowed: Option<bool>,
    pub account: CodexUsageBucket,
    pub model_buckets: BTreeMap<String, CodexUsageBucket>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CodexUsageBucket {
    pub limit_id: Option<String>,
    pub normal_model_slug: Option<String>,
    pub primary: Option<CodexUsageWindow>,
    pub secondary: Option<CodexUsageWindow>,
    pub credits: Option<CodexCredits>,
    pub rate_limit_reached_type: Option<CodexLimitReached>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CodexCredits {
    pub has_credits: bool,
    pub unlimited: bool,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CodexLimitReached {
    RateLimitReached,
    WorkspaceOwnerCreditsDepleted,
    WorkspaceMemberCreditsDepleted,
    WorkspaceOwnerUsageLimitReached,
    WorkspaceMemberUsageLimitReached,
    #[serde(other)]
    Unknown,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CodexUsageWindow {
    pub used_percent: f64,
    pub resets_at: Option<i64>,
    pub window_duration_mins: Option<i64>,
}
