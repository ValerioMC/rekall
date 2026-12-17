use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use rekall_core::codex::{CodexClient, CodexModel};
use rekall_core::voice::{
    VoiceEffortOption, VoiceLanguage, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceOptions,
    VoiceUnavailableReason,
};
use rekall_kernel::{InternalFailure, RekallError, Result};
use rekall_store::SessionProvider;
use serde::Deserialize;
use serde_json::{json, Value};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt};
use tokio::time::timeout;

use crate::codex::app_server::AppServer;
use crate::codex::CodexCli;
use crate::voice::cancel_signal::CancelSignal;
use crate::voice::text_guard::{default_effort_for, effort_label, refinement_prompt};
use crate::voice::whisper_engine::WhisperEngine;

const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

/// Text-only punctuation and capitalization refiner backed by an isolated Codex app-server turn.
#[derive(Clone)]
pub struct CodexVoiceRefiner {
    cli: CodexCli,
    client: Arc<dyn CodexClient>,
    timeout: Duration,
}

impl CodexVoiceRefiner {
    pub fn new(cli: CodexCli, client: Arc<dyn CodexClient>) -> Self {
        Self { cli, client, timeout: DEFAULT_TIMEOUT }
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }

    pub async fn options(&self, requested_model: Option<&str>, whisper: &WhisperEngine) -> Result<VoiceOptions> {
        let local_asr = whisper.status().await;
        if self.cli.locate().await.is_none() {
            return Ok(VoiceOptions {
                provider: SessionProvider::Codex,
                mode: VoiceMode::LocalAsrWithRefinement,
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
                    mode: VoiceMode::LocalAsrWithRefinement,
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
                    mode: VoiceMode::LocalAsrWithRefinement,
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
            mode: VoiceMode::LocalAsrWithRefinement,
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
        let binary = self.cli.require().await?;
        let temp_dir = tempfile::Builder::new()
            .prefix("rekall-voice-codex-")
            .tempdir()
            .map_err(|failure| RekallError::internal(InternalFailure::Io, failure))?;

        let mut command = self.cli.command(&binary).await;
        command
            .current_dir(temp_dir.path())
            .args(["app-server", "-c", "mcp_servers={}"])
            .stderr(Stdio::null());

        let (mut server, _) = AppServer::start(command).await?;
        let opened: ThreadStarted = server
            .request(
                "thread/start",
                json!({
                    "cwd": temp_dir.path(),
                    "model": model,
                    "ephemeral": true,
                    "approvalPolicy": "on-request",
                    "sandbox": "read-only",
                }),
            )
            .await?;

        let (mut child, mut input, output, mut next_id) = server.into_parts();
        let prompt = refinement_prompt(text, language);
        next_id += 1;
        let turn_req_id = next_id;
        let turn_req = json!({
            "id": turn_req_id,
            "method": "turn/start",
            "params": {
                "threadId": opened.thread.id,
                "effort": effort,
                "input": [{ "type": "text", "text": prompt, "textElements": [] }],
            }
        });
        input
            .write_all(format!("{turn_req}\n").as_bytes())
            .await
            .map_err(|failure| RekallError::conflict(format!("Codex refinement write failed: {failure}")))?;
        input
            .flush()
            .await
            .map_err(|failure| RekallError::conflict(format!("Codex refinement flush failed: {failure}")))?;

        let mut lines = output.lines();
        let read_turn = async {
            let mut delta_text = String::new();
            let mut completed_text: Option<String> = None;
            loop {
                let maybe_line = lines
                    .next_line()
                    .await
                    .map_err(|failure| RekallError::conflict(format!("Codex refinement read failed: {failure}")))?;
                let Some(line) = maybe_line else {
                    return Err(RekallError::conflict("Codex closed before finishing voice refinement."));
                };
                let Ok(message) = serde_json::from_str::<Value>(&line) else {
                    continue;
                };
                // Any server-initiated request (approval / tool) is immediately refused.
                if message.get("method").is_some() && message.get("id").is_some() {
                    return Err(RekallError::conflict(
                        "Codex requested a tool or approval during text-only voice refinement.",
                    ));
                }
                if let Some(id) = message.get("id").and_then(Value::as_u64) {
                    if id == u64::from(turn_req_id) {
                        if let Some(error) = message.get("error") {
                            let msg = error.get("message").and_then(Value::as_str).unwrap_or("Codex refinement error");
                            return Err(RekallError::conflict(msg.to_owned()));
                        }
                    }
                    continue;
                }
                let Some(method) = message.get("method").and_then(Value::as_str) else {
                    continue;
                };
                let params = message.get("params").unwrap_or(&Value::Null);
                match method {
                    "item/agentMessage/delta" => {
                        if let Some(delta) = params.get("delta").and_then(Value::as_str) {
                            delta_text.push_str(delta);
                        }
                    }
                    "item/started" | "item/completed" => {
                        if let Some(item) = params.get("item") {
                            let kind = item.get("type").and_then(Value::as_str).unwrap_or("");
                            if matches!(kind, "commandExecution" | "fileChange" | "mcpToolCall") {
                                return Err(RekallError::conflict(
                                    "Codex attempted a tool call during text-only voice refinement.",
                                ));
                            }
                            if method == "item/completed" && kind == "agentMessage" {
                                if let Some(final_text) = item.get("text").and_then(Value::as_str) {
                                    completed_text = Some(final_text.to_owned());
                                }
                            }
                        }
                    }
                    "turn/completed" => {
                        let status = params
                            .get("turn")
                            .and_then(|t| t.get("status"))
                            .and_then(Value::as_str)
                            .unwrap_or("completed");
                        if status == "failed" {
                            let msg = params
                                .get("turn")
                                .and_then(|t| t.get("error"))
                                .and_then(|e| e.get("message"))
                                .and_then(Value::as_str)
                                .unwrap_or("Codex refinement turn failed.");
                            return Err(RekallError::conflict(msg.to_owned()));
                        }
                        return Ok(completed_text.unwrap_or(delta_text));
                    }
                    _ => {}
                }
            }
        };

        let result = tokio::select! {
            _ = cancel.cancelled() => Err(RekallError::conflict("Voice refinement was cancelled.")),
            outcome = timeout(self.timeout, read_turn) => {
                outcome.map_err(|_| RekallError::conflict("Codex voice refinement timed out."))?
            }
        };

        let _ = child.kill().await;
        let _ = child.wait().await;
        drop(temp_dir);
        result
    }
}

#[derive(Deserialize)]
struct ThreadStarted {
    thread: ThreadId,
}

#[derive(Deserialize)]
struct ThreadId {
    id: String,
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
