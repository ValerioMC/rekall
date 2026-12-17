use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use rekall_core::claude::{ClaudeModel, ClaudeModelReader};
use rekall_core::voice::{
    VoiceEffortOption, VoiceLanguage, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceOptions,
    VoiceUnavailableReason,
};
use rekall_kernel::{InternalFailure, RekallError, Result};
use rekall_store::SessionProvider;
use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::Command;
use tokio::time::timeout;

use crate::cli::ClaudeCli;
use crate::voice::cancel_signal::CancelSignal;
use crate::voice::text_guard::{default_effort_for, effort_label, refinement_prompt};
use crate::voice::whisper_engine::WhisperEngine;

const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

/// Text-only punctuation and capitalization refiner backed by isolated Claude Code print mode.
#[derive(Clone)]
pub struct ClaudeVoiceRefiner {
    cli: ClaudeCli,
    models: Arc<dyn ClaudeModelReader>,
    timeout: Duration,
}

impl ClaudeVoiceRefiner {
    pub fn new(cli: ClaudeCli, models: Arc<dyn ClaudeModelReader>) -> Self {
        Self { cli, models, timeout: DEFAULT_TIMEOUT }
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }

    pub async fn options(&self, requested_model: Option<&str>, whisper: &WhisperEngine) -> Result<VoiceOptions> {
        let local_asr = whisper.status().await;
        if self.cli.locate().await.is_none() {
            return Ok(VoiceOptions {
                provider: SessionProvider::Claude,
                mode: VoiceMode::LocalAsrWithRefinement,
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
                    mode: VoiceMode::LocalAsrWithRefinement,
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
                    mode: VoiceMode::LocalAsrWithRefinement,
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
            mode: VoiceMode::LocalAsrWithRefinement,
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

    pub(crate) async fn refine(
        &self,
        text: &str,
        language: VoiceLanguage,
        model: Option<&str>,
        effort: Option<&str>,
        cancel: &CancelSignal,
    ) -> Result<String> {
        if cancel.is_cancelled() {
            return Err(RekallError::conflict("Voice refinement was cancelled."));
        }
        let binary = self
            .cli
            .locate()
            .await
            .ok_or_else(|| RekallError::conflict("Claude Code CLI was not found."))?;
        let temp_dir = tempfile::Builder::new()
            .prefix("rekall-voice-claude-")
            .tempdir()
            .map_err(|failure| RekallError::internal(InternalFailure::Io, failure))?;

        let mut command = Command::new(&binary);
        command
            .args([
                "-p",
                "--verbose",
                "--output-format",
                "stream-json",
                "--no-session-persistence",
                "--strict-mcp-config",
                "--safe-mode",
                "--tools",
                "",
            ])
            .current_dir(temp_dir.path())
            .env_clear()
            .envs(self.cli.environment().await)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true);
        if let Some(m) = model {
            command.args(["--model", m]);
        }
        if let Some(e) = effort {
            command.args(["--effort", e]);
        }

        let mut child = command
            .spawn()
            .map_err(|failure| RekallError::conflict(format!("Could not start Claude Code for refinement: {failure}")))?;
        let mut stdin = child.stdin.take().expect("Claude stdin was requested");
        let stdout = child.stdout.take().expect("Claude stdout was requested");

        let prompt = refinement_prompt(text, language);
        stdin
            .write_all(prompt.as_bytes())
            .await
            .map_err(|failure| RekallError::conflict(format!("Could not write text to Claude Code: {failure}")))?;
        drop(stdin);

        let mut lines = BufReader::new(stdout).lines();
        let read_output = async {
            let mut collected = String::new();
            let mut result_text: Option<String> = None;
            while let Some(line) = lines
                .next_line()
                .await
                .map_err(|failure| RekallError::conflict(format!("Claude Code stream error: {failure}")))?
            {
                let Ok(message) = serde_json::from_str::<Value>(&line) else {
                    continue;
                };
                let kind = message.get("type").and_then(Value::as_str).unwrap_or("");
                match kind {
                    "control_request" => {
                        return Err(RekallError::conflict(
                            "Claude Code requested a tool permission during text-only voice refinement.",
                        ));
                    }
                    "assistant" => {
                        if let Some(content) = message.get("message").and_then(|m| m.get("content")).and_then(Value::as_array) {
                            for block in content {
                                let block_type = block.get("type").and_then(Value::as_str).unwrap_or("");
                                if block_type == "tool_use" {
                                    return Err(RekallError::conflict(
                                        "Claude Code attempted a tool call during text-only voice refinement.",
                                    ));
                                }
                                if block_type == "text" {
                                    if let Some(chunk) = block.get("text").and_then(Value::as_str) {
                                        collected.push_str(chunk);
                                    }
                                }
                            }
                        }
                    }
                    "result" => {
                        if message.get("is_error").and_then(Value::as_bool) == Some(true) {
                            let err = message
                                .get("result")
                                .and_then(Value::as_str)
                                .unwrap_or("Claude Code refinement failed.");
                            return Err(RekallError::conflict(err.to_owned()));
                        }
                        if let Some(final_text) = message.get("result").and_then(Value::as_str) {
                            result_text = Some(final_text.to_owned());
                        }
                    }
                    _ => {}
                }
            }
            Ok(result_text.unwrap_or(collected))
        };

        let result = tokio::select! {
            _ = cancel.cancelled() => Err(RekallError::conflict("Voice refinement was cancelled.")),
            outcome = timeout(self.timeout, read_output) => {
                outcome.map_err(|_| RekallError::conflict("Claude Code voice refinement timed out."))?
            }
        };

        let _ = child.kill().await;
        let _ = child.wait().await;
        drop(temp_dir);
        result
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
