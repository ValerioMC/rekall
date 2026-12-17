use std::sync::Arc;

use rekall_core::claude::{ClaudeModel, ClaudeModelReader};
use rekall_core::voice::{
    VoiceEffortOption, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceOptions,
    VoiceUnavailableReason,
};
use rekall_kernel::{RekallError, Result};
use rekall_store::SessionProvider;

use crate::cli::ClaudeCli;
use crate::voice::text_guard::{default_effort_for, effort_label};
use crate::voice::whisper_engine::WhisperEngine;

/// The Claude Code models and efforts voice settings offer; speech itself is transcribed by whisper.
#[derive(Clone)]
pub struct ClaudeVoiceCatalog {
    cli: ClaudeCli,
    models: Arc<dyn ClaudeModelReader>,
}

impl ClaudeVoiceCatalog {
    pub fn new(cli: ClaudeCli, models: Arc<dyn ClaudeModelReader>) -> Self {
        Self { cli, models }
    }

    pub async fn options(&self, requested_model: Option<&str>, whisper: &WhisperEngine) -> Result<VoiceOptions> {
        let local_asr = whisper.status().await;
        if self.cli.locate().await.is_none() {
            return Ok(VoiceOptions {
                provider: SessionProvider::Claude,
                mode: VoiceMode::LocalAsr,
                available: false,
                unavailable_reason: Some(VoiceUnavailableReason::AccountUnavailable),
                unavailable_message: Some("Claude Code CLI was not found. Install and sign in to Claude Code to use voice dictation.".into()),
                models: Vec::new(),
                selected_model: None,
                efforts: Vec::new(),
                default_effort: None,
                languages: VoiceLanguageOption::catalog(),
                local_asr: Some(local_asr),
            });
        }
        let catalog = match self.models.models().await {
            Ok(models) if !models.is_empty() => models,
            Ok(_) => {
                return Ok(VoiceOptions {
                    provider: SessionProvider::Claude,
                    mode: VoiceMode::LocalAsr,
                    available: false,
                    unavailable_reason: Some(VoiceUnavailableReason::AccountUnavailable),
                    unavailable_message: Some("No Claude Code models are available on this account.".into()),
                    models: Vec::new(),
                    selected_model: None,
                    efforts: Vec::new(),
                    default_effort: None,
                    languages: VoiceLanguageOption::catalog(),
                    local_asr: Some(local_asr),
                });
            }
            Err(failure) => {
                return Ok(VoiceOptions {
                    provider: SessionProvider::Claude,
                    mode: VoiceMode::LocalAsr,
                    available: false,
                    unavailable_reason: Some(VoiceUnavailableReason::AccountUnavailable),
                    unavailable_message: Some(format!("Claude Code account is unavailable: {failure}")),
                    models: Vec::new(),
                    selected_model: None,
                    efforts: Vec::new(),
                    default_effort: None,
                    languages: VoiceLanguageOption::catalog(),
                    local_asr: Some(local_asr),
                });
            }
        };

        let models: Vec<VoiceModelOption> = catalog
            .iter()
            .map(|item| VoiceModelOption { id: item.value.clone(), display_name: item.display_name.clone() })
            .collect();
        let selected = resolve_claude_model(requested_model, &catalog);
        let efforts = selected.map(claude_efforts).unwrap_or_default();
        let default_effort = default_effort_for(&efforts);

        let (available, unavailable_reason, unavailable_message) = if !local_asr.binary_found {
            (
                false,
                Some(VoiceUnavailableReason::LocalPrerequisiteMissing),
                Some(format!("Local `whisper-cli` was not found in PATH. {}", local_asr.install_hint)),
            )
        } else if local_asr.model_name.is_none() {
            (
                false,
                Some(VoiceUnavailableReason::LocalPrerequisiteMissing),
                Some(format!(
                    "Local Whisper model not found in {}. {}",
                    local_asr.expected_model_dir, local_asr.install_hint
                )),
            )
        } else {
            (true, None, None)
        };

        Ok(VoiceOptions {
            provider: SessionProvider::Claude,
            mode: VoiceMode::LocalAsr,
            available,
            unavailable_reason,
            unavailable_message,
            models,
            selected_model: selected.map(|m| m.value.clone()),
            efforts,
            default_effort,
            languages: VoiceLanguageOption::catalog(),
            local_asr: Some(local_asr),
        })
    }

    pub async fn validate_selection(
        &self,
        requested_model: Option<&str>,
        requested_effort: Option<&str>,
    ) -> Result<(Option<String>, Option<String>)> {
        let _ = self
            .cli
            .locate()
            .await
            .ok_or_else(|| RekallError::conflict("Claude Code CLI was not found."))?;
        let catalog = self.models.models().await?;
        if catalog.is_empty() {
            return Err(RekallError::conflict("No Claude Code models are available on this account."));
        }
        let chosen_model = match requested_model {
            Some(explicit) => catalog
                .iter()
                .find(|item| item.value == explicit)
                .ok_or_else(|| RekallError::illegal(format!("Model '{explicit}' is not available in Claude Code.")))?,
            None => &catalog[0],
        };
        let efforts = claude_efforts(chosen_model);
        let chosen_effort = match requested_effort {
            Some(explicit) => {
                if !efforts.iter().any(|candidate| candidate.id == explicit) {
                    return Err(RekallError::illegal(format!(
                        "Reasoning effort '{explicit}' is not supported by Claude Code model '{}'.",
                        chosen_model.value
                    )));
                }
                Some(explicit.to_owned())
            }
            None => default_effort_for(&efforts),
        };
        Ok((Some(chosen_model.value.clone()), chosen_effort))
    }
}

fn resolve_claude_model<'a>(requested: Option<&str>, catalog: &'a [ClaudeModel]) -> Option<&'a ClaudeModel> {
    if let Some(req) = requested {
        if let Some(found) = catalog.iter().find(|item| item.value == req) {
            return Some(found);
        }
    }
    catalog.first()
}

fn claude_efforts(model: &ClaudeModel) -> Vec<VoiceEffortOption> {
    if model.supports_effort == Some(false) {
        return Vec::new();
    }
    model
        .supported_effort_levels
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .map(|level| VoiceEffortOption { id: level.clone(), label: effort_label(level) })
        .collect()
}
