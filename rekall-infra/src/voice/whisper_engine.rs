use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use rekall_core::voice::{LocalAsrStatus, VoiceLanguage};
use rekall_kernel::{InternalFailure, RekallError, Result};
use tokio::process::Command;
use tokio::time::timeout;

use crate::cli::{search_path, EnvironmentSource};
use crate::login_shell::is_executable;
use crate::voice::cancel_signal::CancelSignal;

const PREFERRED_MODEL: &str = "ggml-small.bin";
const FALLBACK_MODEL: &str = "ggml-base.bin";
const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);
const REKALL_VOCABULARY: &str = "Rekall, task, wrapup, blueprint, frontend, backend, effort, Claude Code, Codex, Antigravity";

/// Local `whisper-cli` transcription engine used for Codex and Claude Code live dictation.
#[derive(Clone)]
pub struct WhisperEngine {
    voice_dir: PathBuf,
    shell: Arc<dyn EnvironmentSource>,
    binary_override: Option<PathBuf>,
    timeout: Duration,
}

impl WhisperEngine {
    pub fn new(voice_dir: PathBuf, shell: Arc<dyn EnvironmentSource>) -> Self {
        Self { voice_dir, shell, binary_override: None, timeout: DEFAULT_TIMEOUT }
    }

    pub fn with_binary(mut self, binary: PathBuf) -> Self {
        self.binary_override = Some(binary);
        self
    }

    pub fn with_timeout(mut self, timeout: Duration) -> Self {
        self.timeout = timeout;
        self
    }

    pub async fn locate_binary(&self) -> Option<PathBuf> {
        if let Some(path) = &self.binary_override {
            return is_executable(path).then(|| path.clone());
        }
        let env = self.shell.current().await;
        let name = if cfg!(windows) { "whisper-cli.exe" } else { "whisper-cli" };
        search_path(env.get("PATH").map(String::as_str))
            .into_iter()
            .map(|dir| PathBuf::from(dir).join(name))
            .find(|candidate| is_executable(candidate))
    }

    pub fn locate_model(&self) -> Option<(String, PathBuf)> {
        for candidate in [PREFERRED_MODEL, FALLBACK_MODEL] {
            let path = self.voice_dir.join(candidate);
            if path.is_file() {
                return Some((candidate.to_owned(), path));
            }
        }
        None
    }

    pub async fn status(&self) -> LocalAsrStatus {
        let binary_found = self.locate_binary().await.is_some();
        let model_name = self.locate_model().map(|(name, _)| name);
        let expected_model_dir = self.voice_dir.to_string_lossy().into_owned();
        let install_hint = format!(
            "Install whisper-cpp (`brew install whisper-cpp`) and place {PREFERRED_MODEL} (or {FALLBACK_MODEL}) in {expected_model_dir}"
        );
        LocalAsrStatus { binary_found, model_name, expected_model_dir, install_hint }
    }

    pub async fn require_ready(&self) -> Result<(PathBuf, PathBuf)> {
        let binary = self.locate_binary().await.ok_or_else(|| {
            RekallError::conflict(format!(
                "Local transcription requires `whisper-cli` in PATH. Install whisper-cpp (`brew install whisper-cpp`) and place {PREFERRED_MODEL} in {}.",
                self.voice_dir.display()
            ))
        })?;
        let (_, model) = self.locate_model().ok_or_else(|| {
            RekallError::conflict(format!(
                "Local Whisper model not found. Place {PREFERRED_MODEL} (preferred) or {FALLBACK_MODEL} in {}.",
                self.voice_dir.display()
            ))
        })?;
        Ok((binary, model))
    }

    pub(crate) async fn transcribe_chunk(
        &self,
        wav_bytes: &[u8],
        language: VoiceLanguage,
        continuity: &str,
        cancel: &CancelSignal,
    ) -> Result<(String, Option<VoiceLanguage>)> {
        if cancel.is_cancelled() {
            return Err(RekallError::conflict("Voice transcription was cancelled."));
        }
        let (binary, model) = self.require_ready().await?;
        let temp_wav = write_private_wav(wav_bytes)?;
        let prompt = build_whisper_prompt(continuity);
        let env = self.shell.current().await;
        let mut command = Command::new(&binary);
        command
            .args([
                "-m",
                &model.to_string_lossy(),
                "-f",
                &temp_wav.path().to_string_lossy(),
                "-l",
                language.code(),
                "--no-timestamps",
                "--prompt",
                &prompt,
            ])
            .env_clear()
            .envs(env)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        let child = command
            .spawn()
            .map_err(|failure| RekallError::conflict(format!("Could not start whisper-cli: {failure}")))?;

        let output = tokio::select! {
            _ = cancel.cancelled() => {
                drop(temp_wav);
                return Err(RekallError::conflict("Voice transcription was cancelled."));
            }
            result = timeout(self.timeout, child.wait_with_output()) => {
                drop(temp_wav);
                result
                    .map_err(|_| RekallError::conflict("Local whisper-cli transcription timed out."))?
                    .map_err(|failure| RekallError::conflict(format!("Local whisper-cli failed: {failure}")))?
            }
        };

        if !output.status.success() {
            return Err(RekallError::conflict(format!(
                "Local whisper-cli exited with status {}.",
                output.status
            )));
        }

        let text = clean_whisper_stdout(&String::from_utf8_lossy(&output.stdout));
        let detected = if language.is_explicit() {
            Some(language)
        } else {
            parse_detected_language(&String::from_utf8_lossy(&output.stderr))
        };
        Ok((text, detected))
    }
}

fn write_private_wav(wav_bytes: &[u8]) -> Result<tempfile::NamedTempFile> {
    use std::io::Write;
    let mut file = tempfile::Builder::new()
        .prefix("rekall-voice-")
        .suffix(".wav")
        .tempfile()
        .map_err(|failure| RekallError::internal(InternalFailure::Io, failure))?;
    file.write_all(wav_bytes)
        .map_err(|failure| RekallError::internal(InternalFailure::Io, failure))?;
    file.flush()
        .map_err(|failure| RekallError::internal(InternalFailure::Io, failure))?;
    Ok(file)
}

fn build_whisper_prompt(continuity: &str) -> String {
    let trimmed = continuity.trim();
    if trimmed.is_empty() {
        REKALL_VOCABULARY.to_owned()
    } else {
        format!("{REKALL_VOCABULARY}. {trimmed}")
    }
}

fn clean_whisper_stdout(stdout: &str) -> String {
    let mut parts = Vec::new();
    for line in stdout.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "[BLANK_AUDIO]" || trimmed == "(blank audio)" {
            continue;
        }
        // Strip optional `[00:00:00.000 --> 00:00:02.000]` prefix if a build ignores --no-timestamps.
        let cleaned = match trimmed.strip_prefix('[') {
            Some(rest) if rest.contains("-->") => rest.split_once(']').map_or(trimmed, |(_, tail)| tail.trim()),
            _ => trimmed,
        };
        if !cleaned.is_empty() && cleaned != "[BLANK_AUDIO]" {
            parts.push(cleaned);
        }
    }
    parts.join(" ")
}

fn parse_detected_language(stderr: &str) -> Option<VoiceLanguage> {
    for line in stderr.lines() {
        let lower = line.to_ascii_lowercase();
        if let Some((_, rest)) = lower.split_once("auto-detected language:") {
            let code = rest.trim().split(|ch: char| !ch.is_ascii_alphabetic()).next()?;
            if let Some(lang) = VoiceLanguage::from_detected(code) {
                return Some(lang);
            }
        }
    }
    None
}

pub(crate) fn default_voice_dir(home: &Path) -> PathBuf {
    home.join(".rekall").join("voice")
}
