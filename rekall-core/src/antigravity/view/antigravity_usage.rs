use rekall_kernel::Instant;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(tag = "status", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AntigravityUsage {
    CliMissing,
    Unavailable,
    #[serde(rename_all = "camelCase")]
    Ok {
        buckets: Vec<AntigravityUsageBucket>,
        fetched_at: Instant,
        #[serde(skip)]
        evidence: Option<AntigravityUsageEvidence>,
    },
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AntigravityUsageEvidence {
    pub default_model: Option<String>,
    pub included_usage_is_hard_limit: bool,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AntigravityUsageBucket {
    pub id: String,
    pub group: String,
    pub name: String,
    pub window: String,
    pub used_percent: f64,
    pub resets_at: Option<Instant>,
}
