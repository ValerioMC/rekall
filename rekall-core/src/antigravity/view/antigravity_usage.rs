use rekall_kernel::Instant;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(tag = "status", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AntigravityUsage {
    CliMissing,
    Unavailable,
    #[serde(rename_all = "camelCase")]
    Ok { buckets: Vec<AntigravityUsageBucket>, fetched_at: Instant },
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
