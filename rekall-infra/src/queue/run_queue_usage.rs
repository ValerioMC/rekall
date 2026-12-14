use std::sync::Arc;

use rekall_core::antigravity::{AntigravityClient, AntigravityUsage};
use rekall_core::claude::{ClaudeUsageView, SessionProvider, UsageReader};
use rekall_core::codex::{CodexClient, CodexUsage};
use rekall_core::Clock;
use rekall_kernel::Instant;

use crate::cli::ClaudeCli;
use super::usage_ceiling::{
    assess_antigravity, assess_claude, assess_codex, check_antigravity, check_claude, check_codex, Assessment, Threshold, Verdict,
};

pub struct RunQueueUsage {
    pub claude: Arc<dyn UsageReader>,
    pub claude_cli: ClaudeCli,
    pub codex: Arc<dyn CodexClient>,
    pub antigravity: Arc<dyn AntigravityClient>,
}

pub(super) enum Sample {
    Claude(ClaudeUsageView),
    Codex(CodexUsage),
    Antigravity(AntigravityUsage),
    CliMissing,
    Unavailable,
}

impl RunQueueUsage {
    pub(super) async fn check(
        &self,
        provider: SessionProvider,
        ceiling: Option<i32>,
        model: Option<&str>,
        refresh: bool,
        clock: &Clock,
    ) -> Verdict {
        let Some(ceiling) = ceiling else { return Verdict::go() };
        match provider {
            SessionProvider::Claude => {
                let reading = if refresh { self.claude.refresh().await } else { self.claude.current().await };
                check_claude(&reading, ceiling, model, clock())
            }
            SessionProvider::Codex => check_codex(self.codex.usage(refresh).await, ceiling, clock()),
            SessionProvider::Antigravity => {
                check_antigravity(self.antigravity.usage(refresh).await, ceiling, model, clock())
            }
        }
    }

    pub(super) async fn sample(&self, provider: SessionProvider, refresh: bool) -> Sample {
        match provider {
            SessionProvider::Claude => {
                if self.claude_cli.locate().await.is_none() {
                    return Sample::CliMissing;
                }
                let environment = self.claude_cli.environment().await;
                if ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_OAUTH_TOKEN",
                    "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"]
                    .iter().any(|key| environment.get(*key).is_some_and(|value| !matches!(value.as_str(), "" | "0")))
                {
                    return Sample::Unavailable;
                }
                Sample::Claude(if refresh { self.claude.refresh().await } else { self.claude.current().await })
            }
            SessionProvider::Codex if self.claude_cli.codex().locate().await.is_some() => Sample::Codex(self.codex.usage(refresh).await),
            SessionProvider::Antigravity if self.claude_cli.antigravity().locate().await.is_some() => Sample::Antigravity(self.antigravity.usage(refresh).await),
            SessionProvider::Codex | SessionProvider::Antigravity => Sample::CliMissing,
        }
    }
}

impl Sample {
    pub(super) fn assess(&self, threshold: Threshold, model: Option<&str>, now: Instant) -> Assessment {
        match self {
            Self::Claude(reading) => assess_claude(reading, threshold, model, now),
            Self::Codex(reading) => assess_codex(reading, threshold, model, now),
            Self::Antigravity(reading) => assess_antigravity(reading, threshold, model, now),
            Self::CliMissing => Assessment::CliMissing,
            Self::Unavailable => Assessment::Unavailable,
        }
    }
}
