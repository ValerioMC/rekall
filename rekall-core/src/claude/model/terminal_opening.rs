use rekall_kernel::{RekallError, Result};

use crate::claude::{SessionKind, SessionProvider, TerminalMode, TerminalTarget, TerminalView};

/// What a terminal is opened on and how: whether it skips permission prompts, the model and
/// effort asked for, the work its first line starts, and the kind of session it runs in.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TerminalOpening {
    pub target: TerminalTarget,
    pub provider: SessionProvider,
    pub skip_permissions: bool,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub mode: TerminalMode,
    pub kind: SessionKind,
}

impl TerminalOpening {
    /// The work session that replaces `closing`. On another provider it opens with that provider's
    /// account-default model and effort and keeps the permission stance; otherwise it keeps every choice.
    pub fn renewing(closing: &TerminalView, target: TerminalTarget, provider: Option<SessionProvider>) -> Self {
        let switches = provider.is_some_and(|next| next != closing.provider);
        Self {
            target,
            provider: provider.unwrap_or(closing.provider),
            skip_permissions: closing.skip_permissions,
            model: closing.model.clone().filter(|_| !switches),
            effort: closing.effort.clone().filter(|_| !switches),
            mode: TerminalMode::Work,
            kind: closing.kind,
        }
    }

    pub fn kind_for_live_session(&self, existing: &TerminalView) -> Result<SessionKind> {
        let requires_kind = matches!(self.mode, TerminalMode::Work | TerminalMode::ResumeQuota | TerminalMode::Merge | TerminalMode::MergePullRequest { .. });
        if existing.provider == self.provider && (!requires_kind || existing.kind == self.kind) {
            return Ok(existing.kind);
        }
        Err(RekallError::conflict(format!(
            "{} {} is already open here. Close it to continue with {} {}.",
            existing.provider.label(),
            kind_label(existing.kind),
            self.provider.label(),
            kind_label(self.kind),
        )))
    }
}

impl TerminalOpening {
    pub fn continues_live_discussion(&self, existing: &TerminalView) -> Result<bool> {
        if !self.mode.is_project_discussion() && !existing.mode.is_project_discussion() {
            return Ok(false);
        }
        if self.mode == existing.mode {
            return Ok(true);
        }
        Err(RekallError::conflict(format!(
            "This project's session is taken by {}, and a discussion shares it with nothing else. Close that one to continue.",
            session_label(&existing.mode),
        )))
    }
}

fn session_label(mode: &TerminalMode) -> String {
    match mode {
        TerminalMode::DiscussPage { .. } => "the discussion of a knowledge page".to_string(),
        TerminalMode::DiscussKnowledge => "the discussion of the knowledge base".to_string(),
        TerminalMode::DiscussPrinciple { .. } => "the discussion of a principle".to_string(),
        other => format!("the {} session", other.to_string().to_lowercase().replace('_', " ")),
    }
}

fn kind_label(kind: SessionKind) -> &'static str {
    match kind {
        SessionKind::Chat => "Chat",
        SessionKind::Terminal => "Terminal",
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/claude/model/terminal_opening_tests.rs"]
mod tests;
