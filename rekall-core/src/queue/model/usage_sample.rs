use rekall_kernel::Instant;

use crate::antigravity::AntigravityUsage;
use crate::claude::ClaudeUsageView;
use crate::codex::CodexUsage;
use crate::queue::rule::usage_ceiling::{assess_antigravity, assess_claude, assess_codex, Assessment, Threshold};

pub enum UsageSample {
    Claude(ClaudeUsageView),
    Codex(CodexUsage),
    Antigravity(AntigravityUsage),
    CliMissing,
    Unavailable,
}

impl UsageSample {
    pub fn assess(&self, threshold: Threshold, model: Option<&str>, now: Instant) -> Assessment {
        match self {
            Self::Claude(reading) => assess_claude(reading, threshold, model, now),
            Self::Codex(reading) => assess_codex(reading, threshold, model, now),
            Self::Antigravity(reading) => assess_antigravity(reading, threshold, model, now),
            Self::CliMissing => Assessment::CliMissing,
            Self::Unavailable => Assessment::Unavailable,
        }
    }
}
