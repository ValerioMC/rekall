use std::sync::Arc;

use rekall_core::codex::{CodexClient, CodexModel};
use rekall_core::voice::{
    VoiceEffortOption, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceOptions,
    VoiceUnavailableReason,
};
use rekall_kernel::{RekallError, Result};
use rekall_store::SessionProvider;

use crate::codex::CodexCli;
use crate::voice::text_guard::{default_effort_for, effort_label};
use crate::voice::whisper_engine::WhisperEngine;

/// The Codex models and efforts voice settings offer; speech itself is transcribed by whisper.
#[derive(Clone)]
pub struct CodexVoiceCatalog {
    cli: CodexCli,
    client: Arc<dyn CodexClient>,
}

impl CodexVoiceCatalog {
    pub fn new(cli: CodexCli, client: Arc<dyn CodexClient>) -> Self {
        Self { cli, client }
    }

    pub async fn options(&self, requested_model: Option<&str>, whisper: &WhisperEngine) -> Result<VoiceOptions> {
        let local_asr = whisper.status().await;
        if self.cli.locate().await.is_none() {
            return Ok(VoiceOptions {
                provider: SessionProvider::Codex,
                mode: VoiceMode::LocalAsr,
                available: false,
                unavailable_reason: Some(VoiceUnavailableReason::AccountUnavailable),
                unavailable_message: Some("Codex CLI was not found. Install and sign in to Codex to use voice dictation.".into()),
                models: Vec::new(),
                selected_model: None,
                efforts: Vec::new(),
                default_effort: None,
                languages: VoiceLanguageOption::catalog(),
                local_asr: Some(local_asr),
            });
        }
        let catalog = match self.client.models().await {
            Ok(models) if !models.is_empty() => models,
            Ok(_) => {
                return Ok(VoiceOptions {
                    provider: SessionProvider::Codex,
                    mode: VoiceMode::LocalAsr,
                    available: false,
                    unavailable_reason: Some(VoiceUnavailableReason::AccountUnavailable),
                    unavailable_message: Some("No Codex models are available on this account.".into()),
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
                    provider: SessionProvider::Codex,
                    mode: VoiceMode::LocalAsr,
                    available: false,
                    unavailable_reason: Some(VoiceUnavailableReason::AccountUnavailable),
                    unavailable_message: Some(format!("Codex account is unavailable: {failure}")),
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
            .map(|item| VoiceModelOption { id: item.model.clone(), display_name: item.display_name.clone() })
            .collect();
        let selected = resolve_codex_model(requested_model, &catalog);
        let efforts = selected.map(codex_efforts).unwrap_or_default();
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
            provider: SessionProvider::Codex,
            mode: VoiceMode::LocalAsr,
            available,
            unavailable_reason,
            unavailable_message,
            models,
            selected_model: selected.map(|m| m.model.clone()),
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
        let _ = self.cli.require().await?;
        let catalog = self.client.models().await?;
        if catalog.is_empty() {
            return Err(RekallError::conflict("No Codex models are available on this account."));
        }
        let chosen_model = match requested_model {
            Some(explicit) => catalog
                .iter()
                .find(|item| item.model == explicit)
                .ok_or_else(|| RekallError::illegal(format!("Model '{explicit}' is not available in Codex.")))?,
            None => &catalog[0],
        };
        let efforts = codex_efforts(chosen_model);
        let chosen_effort = match requested_effort {
            Some(explicit) => {
                if !efforts.iter().any(|candidate| candidate.id == explicit) {
                    return Err(RekallError::illegal(format!(
                        "Reasoning effort '{explicit}' is not supported by Codex model '{}'.",
                        chosen_model.model
                    )));
                }
                Some(explicit.to_owned())
            }
            None => default_effort_for(&efforts),
        };
        Ok((Some(chosen_model.model.clone()), chosen_effort))
    }
}

fn resolve_codex_model<'a>(requested: Option<&str>, catalog: &'a [CodexModel]) -> Option<&'a CodexModel> {
    if let Some(req) = requested {
        if let Some(found) = catalog.iter().find(|item| item.model == req) {
            return Some(found);
        }
    }
    catalog.first()
}

fn codex_efforts(model: &CodexModel) -> Vec<VoiceEffortOption> {
    model
        .supported_reasoning_efforts
        .iter()
        .map(|item| VoiceEffortOption {
            id: item.reasoning_effort.clone(),
            label: effort_label(&item.reasoning_effort),
        })
        .collect()
}
