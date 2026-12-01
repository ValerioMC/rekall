use rekall_kernel::{RekallError, Result};
use serde::{Deserialize, Serialize};

use crate::claude::{AntigravitySessionOptions, CodexSessionOptions, SessionProvider};
use crate::queue::ClaudeQueueOptions;

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct QueueLaunch {
    pub provider: SessionProvider,
    pub claude_options: Option<ClaudeQueueOptions>,
    pub codex_options: Option<CodexSessionOptions>,
    pub antigravity_options: Option<AntigravitySessionOptions>,
}

impl QueueLaunch {
    pub(in crate::queue) fn validated(mut self) -> Result<Self> {
        match self.provider {
            SessionProvider::Claude if self.codex_options.is_some() => {
                return Err(RekallError::illegal("Codex options require the Codex provider."));
            }
            SessionProvider::Claude if self.antigravity_options.is_some() => {
                return Err(RekallError::illegal("Antigravity options require the Antigravity provider."));
            }
            SessionProvider::Codex if self.claude_options.is_some() => {
                return Err(RekallError::illegal("Claude Code options require the Claude Code provider."));
            }
            SessionProvider::Codex if self.antigravity_options.is_some() => {
                return Err(RekallError::illegal("Antigravity options require the Antigravity provider."));
            }
            SessionProvider::Antigravity if self.claude_options.is_some() => {
                return Err(RekallError::illegal("Claude Code options require the Claude Code provider."));
            }
            SessionProvider::Antigravity if self.codex_options.is_some() => {
                return Err(RekallError::illegal("Codex options require the Codex provider."));
            }
            SessionProvider::Claude => {
                self.claude_options = self
                    .claude_options
                    .map(|options| ClaudeQueueOptions::new(options.model.as_deref(), options.effort.as_deref()))
                    .transpose()?;
            }
            SessionProvider::Codex => {
                let options = self.codex_options.unwrap_or_default();
                self.codex_options = Some(CodexSessionOptions::new(
                    options.skip_permissions,
                    options.model.as_deref(),
                    options.effort.as_deref(),
                )?);
            }
            SessionProvider::Antigravity => {
                let options = self.antigravity_options.unwrap_or_default();
                self.antigravity_options = Some(AntigravitySessionOptions::new(
                    options.skip_permissions,
                    options.model.as_deref(),
                )?);
            }
        }
        Ok(self)
    }
}
