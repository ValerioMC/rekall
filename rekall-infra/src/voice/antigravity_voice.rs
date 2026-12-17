use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use rekall_core::voice::{
    VoiceEffortOption, VoiceLanguage, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceOptions,
    VoiceUnavailableReason,
};
use rekall_kernel::{InternalFailure, RekallError, Result};
use rekall_store::SessionProvider;
use serde::Deserialize;
use serde_json::{json, Value};
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader, Lines};
use tokio::process::{Child, ChildStdin, ChildStdout, Command};
use tokio::time::timeout;

use crate::antigravity::acp_client::AcpClient;
use crate::antigravity::AntigravityCli;
use crate::voice::cancel_signal::CancelSignal;
use crate::voice::text_guard::{default_effort_for, effort_label};

const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

/// Direct-audio voice adapter backed by an isolated Antigravity ACP session.
#[derive(Clone)]
pub struct AntigravityVoice {
    cli: AntigravityCli,
    timeout: Duration,
}

impl AntigravityVoice {
    pub fn new(cli: AntigravityCli) -> Self {
        Self { cli, timeout: DEFAULT_TIMEOUT }
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }

    pub async fn options(&self, requested_model: Option<&str>) -> Result<VoiceOptions> {
        let Some(binary) = self.cli.locate().await else {
            return Ok(unavailable_options(
                "Antigravity CLI (agy) was not found. Install and sign in to Antigravity to use direct audio dictation.",
            ));
        };
        let temp_dir = create_isolated_dir()?;
        let opened = match open_acp_client(&self.cli, &binary, temp_dir.path()).await {
            Ok(client) => client,
            Err(failure) => {
                return Ok(unavailable_options(format!(
                    "Antigravity account is unavailable for voice dictation: {failure}"
                )));
            }
        };
        let (mut client, audio_supported) = opened;
        if !audio_supported {
            shutdown_client(client).await;
            drop(temp_dir);
            return Ok(unavailable_options("Installed Antigravity CLI does not advertise audio prompt support."));
        }
        let session_reply = match start_acp_session(&mut client, temp_dir.path()).await {
            Ok(reply) => reply,
            Err(failure) => {
                shutdown_client(client).await;
                drop(temp_dir);
                return Ok(unavailable_options(format!(
                    "Antigravity could not start a voice session: {failure}"
                )));
            }
        };

        let mut config_options = session_reply.config_options;
        let models = extract_audio_models(&config_options);
        if models.is_empty() {
            shutdown_client(client).await;
            drop(temp_dir);
            return Ok(unavailable_options("No audio-capable models are available on this Antigravity account."));
        }

        let target_model = resolve_options_model(requested_model, &config_options, &models);
        if let Some(target) = target_model.as_deref() {
            if current_config_value(&config_options, "model").as_deref() != Some(target) {
                if let Ok(updated) = set_config_option(&mut client, &session_reply.session_id, "model", target).await {
                    config_options = updated;
                }
            }
        }
        let efforts = extract_efforts(&config_options);
        let default_effort = default_effort_for(&efforts);

        shutdown_client(client).await;
        drop(temp_dir);

        Ok(VoiceOptions {
            provider: SessionProvider::Antigravity,
            mode: VoiceMode::DirectAudio,
            available: true,
            unavailable_reason: None,
            unavailable_message: None,
            models,
            selected_model: target_model,
            efforts,
            default_effort,
            languages: VoiceLanguageOption::catalog(),
            local_asr: None,
        })
    }

    pub(crate) async fn open_session(
        &self,
        model: Option<&str>,
        effort: Option<&str>,
    ) -> Result<AntigravityVoiceSession> {
        let binary = self.cli.require().await?;
        let temp_dir = create_isolated_dir()?;
        let (mut client, audio_supported) = open_acp_client(&self.cli, &binary, temp_dir.path()).await?;
        if !audio_supported {
            shutdown_client(client).await;
            drop(temp_dir);
            return Err(RekallError::conflict("Antigravity CLI does not support audio input."));
        }
        let session = match start_acp_session(&mut client, temp_dir.path()).await {
            Ok(session) => session,
            Err(failure) => {
                shutdown_client(client).await;
                drop(temp_dir);
                return Err(failure);
            }
        };

        let mut config_options = session.config_options;
        let models = extract_audio_models(&config_options);
        if models.is_empty() {
            shutdown_client(client).await;
            drop(temp_dir);
            return Err(RekallError::conflict("No audio-capable models are available on this Antigravity account."));
        }

        let chosen_model = match model {
            Some(explicit) => {
                if !models.iter().any(|candidate| candidate.id == explicit) {
                    shutdown_client(client).await;
                    drop(temp_dir);
                    return Err(RekallError::illegal(format!(
                        "Model '{explicit}' is not an audio-capable Antigravity model."
                    )));
                }
                explicit.to_owned()
            }
            None => resolve_options_model(None, &config_options, &models)
                .ok_or_else(|| RekallError::conflict("No audio-capable Antigravity model could be selected."))?,
        };

        if current_config_value(&config_options, "model").as_deref() != Some(chosen_model.as_str()) {
            config_options = match set_config_option(&mut client, &session.session_id, "model", &chosen_model).await {
                Ok(updated) => updated,
                Err(failure) => {
                    shutdown_client(client).await;
                    drop(temp_dir);
                    return Err(failure);
                }
            };
            if current_config_value(&config_options, "model").as_deref() != Some(chosen_model.as_str()) {
                shutdown_client(client).await;
                drop(temp_dir);
                return Err(RekallError::conflict(format!(
                    "Antigravity did not confirm model '{chosen_model}'."
                )));
            }
        }

        let efforts = extract_efforts(&config_options);
        let chosen_effort = match effort {
            Some(explicit) => {
                if !efforts.iter().any(|candidate| candidate.id == explicit) {
                    shutdown_client(client).await;
                    drop(temp_dir);
                    return Err(RekallError::illegal(format!(
                        "Reasoning effort '{explicit}' is not supported by Antigravity model '{chosen_model}'."
                    )));
                }
                Some(explicit.to_owned())
            }
            None => default_effort_for(&efforts),
        };

        if let Some(target_effort) = chosen_effort.as_deref() {
            if current_config_value(&config_options, "thought_level").as_deref() != Some(target_effort) {
                config_options = match set_config_option(&mut client, &session.session_id, "thought_level", target_effort).await {
                    Ok(updated) => updated,
                    Err(failure) => {
                        shutdown_client(client).await;
                        drop(temp_dir);
                        return Err(failure);
                    }
                };
                if current_config_value(&config_options, "thought_level").as_deref() != Some(target_effort) {
                    shutdown_client(client).await;
                    drop(temp_dir);
                    return Err(RekallError::conflict(format!(
                        "Antigravity did not confirm reasoning effort '{target_effort}'."
                    )));
                }
            }
        }

        let (process, input, output, next_id) = client.into_parts();
        Ok(AntigravityVoiceSession {
            session_id: session.session_id,
            process,
            input,
            lines: output.lines(),
            next_id,
            _temp_dir: temp_dir,
            timeout: self.timeout,
        })
    }
}

/// Warm isolated ACP session kept open across chunks of one dictation to avoid cold starts.
pub(crate) struct AntigravityVoiceSession {
    session_id: String,
    process: Child,
    input: ChildStdin,
    lines: Lines<BufReader<ChildStdout>>,
    next_id: u32,
    _temp_dir: TempDir,
    timeout: Duration,
}

impl AntigravityVoiceSession {
    pub(crate) async fn transcribe_chunk(
        &mut self,
        wav_bytes: &[u8],
        language: VoiceLanguage,
        continuity: &str,
        cancel: &CancelSignal,
    ) -> Result<(String, Option<VoiceLanguage>)> {
        if cancel.is_cancelled() {
            return Err(RekallError::conflict("Voice transcription was cancelled."));
        }
        self.next_id += 1;
        let request_id = self.next_id;
        let prompt_text = build_audio_prompt(language, continuity);
        let audio_b64 = BASE64.encode(wav_bytes);
        let request = json!({
            "jsonrpc": "2.0",
            "id": request_id,
            "method": "session/prompt",
            "params": {
                "sessionId": self.session_id,
                "prompt": [
                    { "type": "text", "text": prompt_text },
                    { "type": "audio", "mimeType": "audio/wav", "data": audio_b64 },
                ],
            }
        });
        self.send(&request).await?;

        let turn_timeout = self.timeout;
        let outcome = {
            let lines = &mut self.lines;
            let read_turn = async {
                let mut text_buf = String::new();
                loop {
                    let maybe_line = lines
                        .next_line()
                        .await
                        .map_err(|failure| RekallError::conflict(format!("Antigravity ACP stream error: {failure}")))?;
                    let Some(line) = maybe_line else {
                        return Err(RekallError::conflict("Antigravity ACP closed before finishing the chunk."));
                    };
                    let Ok(message) = serde_json::from_str::<Value>(&line) else {
                        continue;
                    };
                    if let Some(method) = message.get("method").and_then(Value::as_str) {
                        if method == "session/request_permission" {
                            return Err(RekallError::conflict(
                                "Antigravity requested a tool permission during voice transcription.",
                            ));
                        }
                        if method == "session/update" {
                            if let Some(update) = message.get("params").and_then(|p| p.get("update")) {
                                let kind = update.get("sessionUpdate").and_then(Value::as_str).unwrap_or("");
                                if kind == "tool_call" {
                                    return Err(RekallError::conflict(
                                        "Antigravity attempted a tool call during voice transcription.",
                                    ));
                                }
                                if kind == "agent_message_chunk" {
                                    if let Some(chunk) = extract_content_text(update.get("content")) {
                                        text_buf.push_str(&chunk);
                                    }
                                }
                            }
                        }
                        continue;
                    }
                    if message.get("id").and_then(Value::as_u64) == Some(u64::from(request_id)) {
                        if let Some(error) = message.get("error") {
                            let msg = error
                                .get("message")
                                .and_then(Value::as_str)
                                .unwrap_or("Antigravity voice prompt failed.");
                            return Err(RekallError::conflict(msg.to_owned()));
                        }
                        return Ok(parse_transcription_reply(&text_buf, language));
                    }
                }
            };

            tokio::select! {
                _ = cancel.cancelled() => Err(RekallError::conflict("Voice transcription was cancelled.")),
                result = timeout(turn_timeout, read_turn) => {
                    match result {
                        Ok(inner) => inner,
                        Err(_) => Err(RekallError::conflict("Antigravity voice transcription timed out.")),
                    }
                }
            }
        };

        if outcome.is_err() {
            self.cancel_turn().await;
        }
        outcome
    }

    async fn cancel_turn(&mut self) {
        let cancel_msg = json!({
            "jsonrpc": "2.0",
            "method": "session/cancel",
            "params": { "sessionId": self.session_id },
        });
        let _ = self.send(&cancel_msg).await;
    }

    async fn send(&mut self, value: &Value) -> Result<()> {
        let line = format!("{value}\n");
        self.input
            .write_all(line.as_bytes())
            .await
            .map_err(|failure| RekallError::conflict(format!("Could not write to Antigravity ACP: {failure}")))?;
        self.input
            .flush()
            .await
            .map_err(|failure| RekallError::conflict(format!("Could not flush Antigravity ACP: {failure}")))
    }

    pub(crate) async fn close(mut self) {
        let _ = self.process.kill().await;
        let _ = self.process.wait().await;
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct InitProbe {
    #[serde(default)]
    agent_capabilities: Option<AgentCapabilities>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AgentCapabilities {
    #[serde(default)]
    prompt_capabilities: Option<PromptCapabilities>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PromptCapabilities {
    #[serde(default)]
    audio: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SessionNewReply {
    session_id: String,
    #[serde(default)]
    config_options: Vec<AcpConfigOption>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SetConfigReply {
    #[serde(default)]
    config_options: Vec<AcpConfigOption>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AcpConfigOption {
    id: String,
    #[serde(default)]
    current_value: Option<String>,
    #[serde(default)]
    options: Vec<AcpSelectValue>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AcpSelectValue {
    value: String,
    #[serde(default)]
    name: String,
}

#[derive(Deserialize)]
struct StructuredTranscript {
    #[serde(default)]
    language: Option<String>,
    #[serde(default)]
    text: String,
}

async fn open_acp_client(cli: &AntigravityCli, binary: &Path, isolated_dir: &Path) -> Result<(AcpClient, bool)> {
    let mut command = build_isolated_acp_command(cli, binary, isolated_dir).await;
    // Start ACP manually so we can inspect promptCapabilities.audio on initialize.
    let mut process = command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|failure| RekallError::conflict(format!("Could not start Antigravity ACP: {failure}")))?;
    let mut input = process.stdin.take().expect("Antigravity stdin was requested");
    let output = process.stdout.take().expect("Antigravity stdout was requested");
    let mut reader = BufReader::new(output);
    let init_req = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": 1,
            "clientCapabilities": {},
            "clientInfo": { "name": "rekall-voice", "version": env!("CARGO_PKG_VERSION") },
        }
    });
    input
        .write_all(format!("{init_req}\n").as_bytes())
        .await
        .map_err(|failure| RekallError::conflict(format!("Antigravity ACP init write failed: {failure}")))?;
    input
        .flush()
        .await
        .map_err(|failure| RekallError::conflict(format!("Antigravity ACP init flush failed: {failure}")))?;

    let init_reply: InitProbe = timeout(Duration::from_secs(20), read_rpc_reply(&mut reader, 1))
        .await
        .map_err(|_| RekallError::conflict("Antigravity ACP initialize timed out."))??;
    let audio_supported = init_reply
        .agent_capabilities
        .and_then(|caps| caps.prompt_capabilities)
        .is_some_and(|prompt| prompt.audio);

    let client = AcpClient::from_initialized(process, input, reader, 1);
    Ok((client, audio_supported))
}

async fn read_rpc_reply<T: serde::de::DeserializeOwned>(reader: &mut BufReader<ChildStdout>, id: u32) -> Result<T> {
    let mut line = String::new();
    loop {
        line.clear();
        let bytes = reader
            .read_line(&mut line)
            .await
            .map_err(|failure| RekallError::conflict(format!("Antigravity ACP read failed: {failure}")))?;
        if bytes == 0 {
            return Err(RekallError::conflict("Antigravity ACP closed before replying."));
        }
        let Ok(message) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        if message.get("id").and_then(Value::as_u64) == Some(u64::from(id)) && message.get("method").is_none() {
            if let Some(error) = message.get("error") {
                let msg = error.get("message").and_then(Value::as_str).unwrap_or("Antigravity ACP error");
                return Err(RekallError::conflict(msg.to_owned()));
            }
            let result = message
                .get("result")
                .cloned()
                .ok_or_else(|| RekallError::conflict("Antigravity ACP reply was empty."))?;
            return serde_json::from_value(result)
                .map_err(|failure| RekallError::conflict(format!("Invalid Antigravity ACP reply: {failure}")));
        }
    }
}

async fn build_isolated_acp_command(cli: &AntigravityCli, binary: &Path, isolated_dir: &Path) -> Command {
    let mut command = cli.command(binary).await;
    command
        .current_dir(isolated_dir)
        .args([
            "acp",
            "--gemini-dir",
            &isolated_dir.to_string_lossy(),
            "--include-default-customizations=false",
            "--disable-telemetry",
        ]);
    command
}

async fn start_acp_session(client: &mut AcpClient, isolated_dir: &Path) -> Result<SessionNewReply> {
    client
        .request(
            "session/new",
            json!({
                "cwd": isolated_dir.to_string_lossy(),
                "mcpServers": [],
            }),
        )
        .await
}

async fn set_config_option(
    client: &mut AcpClient,
    session_id: &str,
    config_id: &str,
    value: &str,
) -> Result<Vec<AcpConfigOption>> {
    let reply: SetConfigReply = client
        .request(
            "session/set_config_option",
            json!({
                "sessionId": session_id,
                "configId": config_id,
                "value": value,
            }),
        )
        .await?;
    Ok(reply.config_options)
}

async fn shutdown_client(client: AcpClient) {
    let (mut process, _, _, _) = client.into_parts();
    let _ = process.kill().await;
    let _ = process.wait().await;
}

fn create_isolated_dir() -> Result<TempDir> {
    tempfile::Builder::new()
        .prefix("rekall-voice-agy-")
        .tempdir()
        .map_err(|failure| RekallError::internal(InternalFailure::Io, failure))
}

fn is_audio_capable_model(id: &str) -> bool {
    let lower = id.to_ascii_lowercase();
    lower.starts_with("gemini-") && !lower.contains("orchestrator")
}

fn extract_audio_models(options: &[AcpConfigOption]) -> Vec<VoiceModelOption> {
    options
        .iter()
        .find(|opt| opt.id == "model")
        .map(|opt| {
            opt.options
                .iter()
                .filter(|item| is_audio_capable_model(&item.value))
                .map(|item| VoiceModelOption {
                    id: item.value.clone(),
                    display_name: if item.name.is_empty() { item.value.clone() } else { item.name.clone() },
                })
                .collect()
        })
        .unwrap_or_default()
}

fn extract_efforts(options: &[AcpConfigOption]) -> Vec<VoiceEffortOption> {
    options
        .iter()
        .find(|opt| opt.id == "thought_level")
        .map(|opt| {
            opt.options
                .iter()
                .map(|item| VoiceEffortOption {
                    id: item.value.clone(),
                    label: if item.name.is_empty() { effort_label(&item.value) } else { item.name.clone() },
                })
                .collect()
        })
        .unwrap_or_default()
}

fn current_config_value(options: &[AcpConfigOption], id: &str) -> Option<String> {
    options.iter().find(|opt| opt.id == id).and_then(|opt| opt.current_value.clone())
}

fn resolve_options_model(
    requested: Option<&str>,
    config_options: &[AcpConfigOption],
    models: &[VoiceModelOption],
) -> Option<String> {
    if let Some(req) = requested {
        if models.iter().any(|model| model.id == req) {
            return Some(req.to_owned());
        }
    }
    if let Some(current) = current_config_value(config_options, "model") {
        if models.iter().any(|model| model.id == current) {
            return Some(current);
        }
    }
    models.first().map(|model| model.id.clone())
}

fn build_audio_prompt(language: VoiceLanguage, continuity: &str) -> String {
    let lang_line = if language.is_explicit() {
        format!(
            "Spoken language: {} ({}). Transcribe strictly in this language and never translate.",
            language.label(),
            language.code()
        )
    } else {
        "Detect the spoken language (ISO-639-1 code such as it, en, es, fr, de, pt) and transcribe strictly in that language without translating.".to_owned()
    };
    let context_line = if continuity.trim().is_empty() {
        String::new()
    } else {
        format!("\nPrevious dictated words for continuity only (do NOT repeat them): {continuity}")
    };
    format!(
        "Transcribe the attached audio verbatim for task dictation.\n\
         {lang_line}{context_line}\n\
         Rules:\n\
         - Do not use any tools.\n\
         - Keep technical terms (frontend, backend, effort, API, Rekall) verbatim.\n\
         - Return ONLY valid JSON with shape {{\"language\":\"<iso-639-1>\",\"text\":\"<verbatim transcription>\"}}. If the audio is silent, return {{\"language\":\"\",\"text\":\"\"}}."
    )
}

fn parse_transcription_reply(raw: &str, requested: VoiceLanguage) -> (String, Option<VoiceLanguage>) {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return (String::new(), requested.is_explicit().then_some(requested));
    }
    let json_candidate = strip_code_fence(trimmed);
    if let Ok(parsed) = serde_json::from_str::<StructuredTranscript>(json_candidate) {
        let detected = if requested.is_explicit() {
            Some(requested)
        } else {
            parsed.language.as_deref().and_then(VoiceLanguage::from_detected)
        };
        return (parsed.text.trim().to_owned(), detected);
    }
    (trimmed.to_owned(), requested.is_explicit().then_some(requested))
}

fn strip_code_fence(text: &str) -> &str {
    let trimmed = text.trim();
    if let Some(rest) = trimmed.strip_prefix("```") {
        let after_lang = rest.split_once('\n').map_or(rest, |(_, body)| body);
        return after_lang.trim().strip_suffix("```").unwrap_or(after_lang).trim();
    }
    trimmed
}

fn extract_content_text(content: Option<&Value>) -> Option<String> {
    let content = content?;
    if let Some(text) = content.get("text").and_then(Value::as_str) {
        return Some(text.to_owned());
    }
    content.as_str().map(str::to_owned)
}

fn unavailable_options(message: impl Into<String>) -> VoiceOptions {
    VoiceOptions {
        provider: SessionProvider::Antigravity,
        mode: VoiceMode::DirectAudio,
        available: false,
        unavailable_reason: Some(VoiceUnavailableReason::AccountUnavailable),
        unavailable_message: Some(message.into()),
        models: Vec::new(),
        selected_model: None,
        efforts: Vec::new(),
        default_effort: None,
        languages: VoiceLanguageOption::catalog(),
        local_asr: None,
    }
}
