use std::collections::HashMap;
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use rekall_core::claude::{ClaudeModel, ClaudeModelReader};
use rekall_core::codex::{CodexClient, CodexModel, CodexSetup, CodexUsage};
use rekall_core::voice::{
    validate_wav_chunk, VoiceAudioChunk, VoiceLanguage, VoiceMode, VoiceSelection, VoiceTranscriber,
    VoiceUnavailableReason,
};
use rekall_kernel::Result;
use rekall_store::SessionProvider;
use tempfile::TempDir;

use super::*;
use crate::antigravity::AntigravityCli;
use crate::cli::{ClaudeCli, EnvironmentSource};
use crate::codex::CodexCli;

struct StaticEnv(HashMap<String, String>);

#[async_trait]
impl EnvironmentSource for StaticEnv {
    async fn current(&self) -> HashMap<String, String> {
        self.0.clone()
    }
}

struct FakeCodexClient(Vec<CodexModel>);

#[async_trait]
impl CodexClient for FakeCodexClient {
    async fn models(&self) -> Result<Vec<CodexModel>> {
        Ok(self.0.clone())
    }
    async fn usage(&self, _: bool) -> CodexUsage {
        CodexUsage::Unavailable
    }
    async fn setup(&self) -> Result<CodexSetup> {
        Ok(CodexSetup::Connected)
    }
    async fn install(&self) -> Result<CodexSetup> {
        Ok(CodexSetup::Connected)
    }
}

struct FakeClaudeModels(Vec<ClaudeModel>);

#[async_trait]
impl ClaudeModelReader for FakeClaudeModels {
    async fn models(&self) -> Result<Vec<ClaudeModel>> {
        Ok(self.0.clone())
    }
}

fn write_executable(dir: &Path, name: &str, script: &str) -> PathBuf {
    let path = dir.join(name);
    fs::write(&path, script).expect("write script");
    let mut perms = fs::metadata(&path).expect("metadata").permissions();
    perms.set_mode(0o755);
    fs::set_permissions(&path, perms).expect("chmod");
    path
}

fn sample_wav(duration_ms: u32) -> VoiceAudioChunk {
    let sample_rate = 16_000u32;
    let num_samples = (sample_rate * duration_ms / 1000).max(1);
    let data_size = num_samples * 2;
    let riff_size = 36 + data_size;
    let mut bytes = Vec::with_capacity(44 + data_size as usize);
    bytes.extend_from_slice(b"RIFF");
    bytes.extend_from_slice(&riff_size.to_le_bytes());
    bytes.extend_from_slice(b"WAVE");
    bytes.extend_from_slice(b"fmt ");
    bytes.extend_from_slice(&16u32.to_le_bytes());
    bytes.extend_from_slice(&1u16.to_le_bytes()); // PCM
    bytes.extend_from_slice(&1u16.to_le_bytes()); // mono
    bytes.extend_from_slice(&sample_rate.to_le_bytes());
    bytes.extend_from_slice(&(sample_rate * 2).to_le_bytes()); // byte rate
    bytes.extend_from_slice(&2u16.to_le_bytes()); // block align
    bytes.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
    bytes.extend_from_slice(b"data");
    bytes.extend_from_slice(&data_size.to_le_bytes());
    bytes.resize(44 + data_size as usize, 0u8);
    validate_wav_chunk(bytes).expect("valid wav")
}

fn env_with_path(bin_dir: &Path, home: &Path) -> Arc<dyn EnvironmentSource> {
    let mut map = HashMap::new();
    map.insert("PATH".into(), format!("{}:/usr/bin:/bin", bin_dir.display()));
    map.insert("HOME".into(), home.to_string_lossy().into_owned());
    Arc::new(StaticEnv(map))
}

fn default_codex_models() -> Vec<CodexModel> {
    serde_json::from_value(serde_json::json!([
        {
            "model": "gpt-5.3-codex",
            "displayName": "GPT-5.3 Codex",
            "supportedReasoningEfforts": [
                { "reasoningEffort": "low" },
                { "reasoningEffort": "medium" },
                { "reasoningEffort": "high" }
            ]
        }
    ]))
    .expect("valid codex models json")
}

fn default_claude_models() -> Vec<ClaudeModel> {
    vec![ClaudeModel {
        value: "claude-sonnet-4-6".into(),
        display_name: "Claude Sonnet 4.6".into(),
        resolved_model: None,
        supports_effort: Some(true),
        supported_effort_levels: Some(vec!["low".into(), "medium".into(), "high".into()]),
    }]
}

fn fake_agy_script(mode: &str, log_path: &Path) -> String {
    format!(
        r#"#!/usr/bin/env python3
import sys, json

MODE = {mode:?}
LOG = {log:?}

def log(msg):
    with open(LOG, "a") as f:
        f.write(msg + "\n")

log("SPAWN:" + " ".join(sys.argv[1:]))
current_model = "gemini-4-neon"
current_thought = "high"
chunk_n = 0

def config_options():
    efforts = [{{"value":"low","name":"Low"}},{{"value":"medium","name":"Medium"}},{{"value":"high","name":"High"}}]
    if current_model == "gemini-4-neon":
        efforts.append({{"value":"xhigh","name":"Extra"}})
    return [
        {{
            "id": "model",
            "currentValue": current_model,
            "options": [
                {{"value": "gemini-4-neon", "name": "Gemini 4 Neon"}},
                {{"value": "gemini-4-carbon", "name": "Gemini 4 Carbon"}},
                {{"value": "claude-sonnet-5-5", "name": "Claude Sonnet 5.5"}},
            ],
        }},
        {{
            "id": "thought_level",
            "currentValue": current_thought,
            "options": efforts,
        }},
    ]

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    msg = json.loads(line)
    method = msg.get("method")
    rid = msg.get("id")
    params = msg.get("params", {{}})
    if method == "initialize":
        sys.stdout.write(json.dumps({{
            "jsonrpc": "2.0",
            "id": rid,
            "result": {{
                "protocolVersion": 1,
                "agentCapabilities": {{"promptCapabilities": {{"audio": True}}}},
                "agentInfo": {{"name": "Fake ACP", "version": "1.0"}},
            }}
        }}) + "\n")
        sys.stdout.flush()
    elif method == "session/new":
        sys.stdout.write(json.dumps({{
            "jsonrpc": "2.0",
            "id": rid,
            "result": {{
                "sessionId": "sess-1",
                "configOptions": config_options(),
            }}
        }}) + "\n")
        sys.stdout.flush()
    elif method == "session/set_config_option":
        cid = params.get("configId")
        val = params.get("value")
        if cid == "model":
            current_model = val
        elif cid == "thought_level":
            current_thought = val
        log(f"CONFIG:{{cid}}={{val}}")
        sys.stdout.write(json.dumps({{
            "jsonrpc": "2.0",
            "id": rid,
            "result": {{"configOptions": config_options()}}
        }}) + "\n")
        sys.stdout.flush()
    elif method == "session/prompt":
        chunk_n += 1
        prompt = params.get("prompt", [])
        text_part = prompt[0].get("text", "") if prompt else ""
        has_audio = any(p.get("type") == "audio" for p in prompt)
        log(f"PROMPT:{{chunk_n}}:audio={{has_audio}}:lang_it={{'Italiano (it)' in text_part}}")
        if MODE == "tool_call":
            sys.stdout.write(json.dumps({{
                "jsonrpc": "2.0",
                "method": "session/update",
                "params": {{"update": {{"sessionUpdate": "tool_call", "toolCallId": "t1"}}}}
            }}) + "\n")
            sys.stdout.flush()
            continue
        if MODE == "slow":
            import time
            time.sleep(5)
        reply = json.dumps({{"language": "it", "text": f"segmento {{chunk_n}}"}})
        sys.stdout.write(json.dumps({{
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {{"update": {{"sessionUpdate": "agent_message_chunk", "content": {{"type": "text", "text": reply}}}}}}
        }}) + "\n")
        sys.stdout.write(json.dumps({{
            "jsonrpc": "2.0",
            "id": rid,
            "result": {{"stopReason": "end_turn"}}
        }}) + "\n")
        sys.stdout.flush()
"#,
        log = log_path.to_string_lossy()
    )
}

fn fake_whisper_script(log_path: &Path) -> String {
    format!(
        r#"#!/usr/bin/env python3
import sys

LOG = {log:?}
args = sys.argv[1:]
with open(LOG, "a") as f:
    f.write("WHISPER:" + " ".join(args) + "\n")

lang = "auto"
if "-l" in args:
    lang = args[args.index("-l") + 1]

if lang == "auto":
    sys.stderr.write("whisper_full_with_state: auto-detected language: it (p = 0.99)\n")
    print("verificare il frontend")
else:
    print("con effort basso")
"#,
        log = log_path.to_string_lossy()
    )
}

fn fake_codex_script(mode: &str, log_path: &Path) -> String {
    format!(
        r#"#!/usr/bin/env python3
import sys, json

MODE = {mode:?}
LOG = {log:?}
with open(LOG, "a") as f:
    f.write("CODEX:" + " ".join(sys.argv[1:]) + "\n")

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    msg = json.loads(line)
    method = msg.get("method")
    rid = msg.get("id")
    params = msg.get("params", {{}})
    if method == "initialize":
        sys.stdout.write(json.dumps({{"id": rid, "result": {{"userAgent": "fake-codex"}}}}) + "\n")
        sys.stdout.flush()
    elif method == "thread/start":
        with open(LOG, "a") as f:
            f.write(f"THREAD:model={{params.get('model')}}:ephemeral={{params.get('ephemeral')}}\n")
        sys.stdout.write(json.dumps({{"id": rid, "result": {{"thread": {{"id": "thr-1"}}}}}}) + "\n")
        sys.stdout.flush()
    elif method == "turn/start":
        with open(LOG, "a") as f:
            f.write(f"TURN:effort={{params.get('effort')}}\n")
        sys.stdout.write(json.dumps({{"id": rid, "result": {{"turn": {{"id": "turn-1"}}}}}}) + "\n")
        if MODE == "tool":
            sys.stdout.write(json.dumps({{"id": 99, "method": "item/commandExecution/requestApproval", "params": {{}}}}) + "\n")
            sys.stdout.flush()
            continue
        if MODE == "alter_words":
            out = "Controllare subito il frontend con effort ridotto."
        else:
            out = "Verificare il frontend con effort basso."
        sys.stdout.write(json.dumps({{"method": "item/agentMessage/delta", "params": {{"delta": out}}}}) + "\n")
        sys.stdout.write(json.dumps({{"method": "turn/completed", "params": {{"turn": {{"status": "completed"}}}}}}) + "\n")
        sys.stdout.flush()
"#,
        log = log_path.to_string_lossy()
    )
}

fn fake_claude_script(mode: &str, log_path: &Path) -> String {
    format!(
        r#"#!/usr/bin/env python3
import sys, json

MODE = {mode:?}
LOG = {log:?}
stdin_text = sys.stdin.read()
with open(LOG, "a") as f:
    f.write("CLAUDE:" + " ".join(sys.argv[1:]) + "\n")
    f.write("STDIN_LEN:" + str(len(stdin_text)) + "\n")

if MODE == "tool":
    sys.stdout.write(json.dumps({{"type": "assistant", "message": {{"content": [{{"type": "tool_use", "name": "Bash"}}]}}}}) + "\n")
    sys.stdout.flush()
    sys.exit(0)

out = "Verificare il frontend con effort basso." if MODE != "alter_words" else "Cambiato completamente testo."
sys.stdout.write(json.dumps({{"type": "assistant", "message": {{"content": [{{"type": "text", "text": out}}]}}}}) + "\n")
sys.stdout.write(json.dumps({{"type": "result", "is_error": False, "result": out}}) + "\n")
sys.stdout.flush()
"#,
        log = log_path.to_string_lossy()
    )
}

fn build_transcriber(
    temp: &TempDir,
    agy_mode: Option<&str>,
    codex_mode: Option<&str>,
    claude_mode: Option<&str>,
    with_whisper: bool,
    whisper_model: Option<&str>,
    timeout: Duration,
) -> (LocalVoiceTranscriber, PathBuf) {
    let bin_dir = temp.path().join("bin");
    let home = temp.path().join("home");
    let voice_dir = home.join(".rekall/voice");
    fs::create_dir_all(&bin_dir).unwrap();
    fs::create_dir_all(&voice_dir).unwrap();
    let log_path = temp.path().join("calls.log");

    if let Some(mode) = agy_mode {
        write_executable(&bin_dir, "agy", &fake_agy_script(mode, &log_path));
    }
    if let Some(mode) = codex_mode {
        write_executable(&bin_dir, "codex", &fake_codex_script(mode, &log_path));
    }
    let claude_override = claude_mode.map(|mode| {
        write_executable(&bin_dir, "claude", &fake_claude_script(mode, &log_path))
            .to_string_lossy()
            .into_owned()
    });
    if with_whisper {
        write_executable(&bin_dir, "whisper-cli", &fake_whisper_script(&log_path));
    }
    if let Some(model_name) = whisper_model {
        fs::write(voice_dir.join(model_name), b"fake-model").unwrap();
    }

    let env = env_with_path(&bin_dir, &home);
    let agy_cli = AntigravityCli::new(home.clone(), env.clone());
    let codex_cli = CodexCli::new(home.clone(), env.clone());
    let claude_cli = ClaudeCli::new(claude_override.as_deref(), home.clone(), env.clone());

    let transcriber = LocalVoiceTranscriber::with_components(
        AntigravityVoice::new(agy_cli).with_timeout(timeout),
        CodexVoiceRefiner::new(codex_cli, Arc::new(FakeCodexClient(default_codex_models()))).with_timeout(timeout),
        ClaudeVoiceRefiner::new(claude_cli, Arc::new(FakeClaudeModels(default_claude_models()))).with_timeout(timeout),
        WhisperEngine::new(voice_dir, env).with_timeout(timeout),
    );
    (transcriber, log_path)
}

#[tokio::test]
async fn antigravity_options_filter_audio_models_and_default_to_low_effort() {
    let temp = TempDir::new().unwrap();
    let (transcriber, _) = build_transcriber(&temp, Some("ok"), None, None, false, None, Duration::from_secs(5));

    let opts = transcriber.options(SessionProvider::Antigravity, Some("gemini-4-carbon")).await.unwrap();
    assert!(opts.available);
    assert_eq!(opts.mode, VoiceMode::DirectAudio);
    assert_eq!(opts.selected_model.as_deref(), Some("gemini-4-carbon"));
    assert_eq!(opts.default_effort.as_deref(), Some("low"));
    assert!(opts.models.iter().any(|m| m.id == "gemini-4-carbon"));
    assert!(!opts.models.iter().any(|m| m.id.contains("claude")));
    assert_eq!(opts.efforts.len(), 3);
    assert!(opts.languages.iter().any(|l| l.code == VoiceLanguage::Auto));
    assert!(opts.languages.iter().any(|l| l.code == VoiceLanguage::It));
}

#[tokio::test]
async fn antigravity_warm_session_reuses_process_and_locks_auto_language() {
    let temp = TempDir::new().unwrap();
    let (transcriber, log_path) = build_transcriber(&temp, Some("ok"), None, None, false, None, Duration::from_secs(5));

    let session = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Antigravity,
            model: Some("gemini-4-carbon".into()),
            effort: Some("low".into()),
            language: VoiceLanguage::Auto,
        })
        .await
        .unwrap();
    assert_eq!(session.mode, VoiceMode::DirectAudio);

    let first = transcriber.transcribe_chunk(session.session_id, sample_wav(1000)).await.unwrap();
    assert_eq!(first.text, "segmento 1");
    assert_eq!(first.detected_language, Some(VoiceLanguage::It));
    assert_eq!(first.sequence, 1);

    let second = transcriber.transcribe_chunk(session.session_id, sample_wav(1000)).await.unwrap();
    assert_eq!(second.text, "segmento 2");
    assert_eq!(second.detected_language, Some(VoiceLanguage::It));
    assert_eq!(second.sequence, 2);

    let finished = transcriber.finish_session(session.session_id, None).await.unwrap();
    assert_eq!(finished.text, "segmento 1 segmento 2");
    assert_eq!(finished.detected_language, Some(VoiceLanguage::It));
    assert_eq!(finished.formatting_applied, None);

    let log = fs::read_to_string(&log_path).unwrap();
    let spawns = log.lines().filter(|l| l.starts_with("SPAWN:")).count();
    assert_eq!(spawns, 1, "warm ACP session must spawn only once");
    assert!(log.contains("CONFIG:model=gemini-4-carbon"));
    assert!(log.contains("CONFIG:thought_level=low"));
    assert!(log.contains("PROMPT:1:audio=True:lang_it=False"));
    assert!(log.contains("PROMPT:2:audio=True:lang_it=True"));
}

#[tokio::test]
async fn codex_pipeline_locks_language_and_refines_text_only() {
    let temp = TempDir::new().unwrap();
    let (transcriber, log_path) =
        build_transcriber(&temp, None, Some("ok"), None, true, Some("ggml-small.bin"), Duration::from_secs(5));

    let session = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Codex,
            model: Some("gpt-5.3-codex".into()),
            effort: None, // should default to low
            language: VoiceLanguage::Auto,
        })
        .await
        .unwrap();

    let c1 = transcriber.transcribe_chunk(session.session_id, sample_wav(1000)).await.unwrap();
    assert_eq!(c1.detected_language, Some(VoiceLanguage::It));
    let c2 = transcriber.transcribe_chunk(session.session_id, sample_wav(1000)).await.unwrap();
    assert_eq!(c2.detected_language, Some(VoiceLanguage::It));

    let finished = transcriber.finish_session(session.session_id, None).await.unwrap();
    assert_eq!(finished.text, "Verificare il frontend con effort basso.");
    assert_eq!(finished.formatting_applied, Some(true));

    let log = fs::read_to_string(&log_path).unwrap();
    assert!(log.contains("-l auto"));
    assert!(log.contains("-l it"));
    assert!(log.contains("THREAD:model=gpt-5.3-codex:ephemeral=True"));
    assert!(log.contains("TURN:effort=low"));
}

#[tokio::test]
async fn claude_pipeline_uses_isolated_print_mode_and_preserves_words_on_alteration() {
    let temp = TempDir::new().unwrap();
    let (transcriber, log_path) =
        build_transcriber(&temp, None, None, Some("alter_words"), true, Some("ggml-base.bin"), Duration::from_secs(5));

    let session = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Claude,
            model: Some("claude-sonnet-4-6".into()),
            effort: Some("low".into()),
            language: VoiceLanguage::It,
        })
        .await
        .unwrap();

    let _ = transcriber.transcribe_chunk(session.session_id, sample_wav(1000)).await.unwrap();
    let finished = transcriber.finish_session(session.session_id, None).await.unwrap();
    // Claude altered words beyond punctuation/case -> keep original and report formatting_applied = false.
    assert_eq!(finished.text, "con effort basso");
    assert_eq!(finished.formatting_applied, Some(false));

    let log = fs::read_to_string(&log_path).unwrap();
    assert!(log.contains("--no-session-persistence"));
    assert!(log.contains("--strict-mcp-config"));
    assert!(log.contains("--safe-mode"));
    assert!(log.contains("--tools "));
    assert!(log.contains("--model claude-sonnet-4-6"));
    assert!(log.contains("--effort low"));
}

#[tokio::test]
async fn distinguishes_account_unavailable_from_missing_local_asr() {
    let temp = TempDir::new().unwrap();
    let (no_codex, _) = build_transcriber(&temp, None, None, None, false, None, Duration::from_secs(5));
    let opts = no_codex.options(SessionProvider::Codex, None).await.unwrap();
    assert!(!opts.available);
    assert_eq!(opts.unavailable_reason, Some(VoiceUnavailableReason::AccountUnavailable));

    let temp2 = TempDir::new().unwrap();
    let (no_whisper, _) = build_transcriber(&temp2, None, Some("ok"), None, false, None, Duration::from_secs(5));
    let opts2 = no_whisper.options(SessionProvider::Codex, None).await.unwrap();
    assert!(!opts2.available);
    assert_eq!(opts2.unavailable_reason, Some(VoiceUnavailableReason::LocalPrerequisiteMissing));
    assert!(!opts2.models.is_empty());
}

#[tokio::test]
async fn rejects_incompatible_model_or_effort_before_opening_session() {
    let temp = TempDir::new().unwrap();
    let (transcriber, _) = build_transcriber(&temp, Some("ok"), Some("ok"), None, true, Some("ggml-small.bin"), Duration::from_secs(5));

    let err = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Antigravity,
            model: Some("claude-sonnet-5-5".into()),
            effort: None,
            language: VoiceLanguage::Auto,
        })
        .await
        .unwrap_err();
    assert!(err.is_illegal_argument());

    let err2 = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Codex,
            model: Some("gpt-5.3-codex".into()),
            effort: Some("nonexistent".into()),
            language: VoiceLanguage::It,
        })
        .await
        .unwrap_err();
    assert!(err2.is_illegal_argument());
}

#[tokio::test]
async fn refuses_tool_requests_across_all_three_providers() {
    let temp = TempDir::new().unwrap();
    let (transcriber, _) = build_transcriber(
        &temp,
        Some("tool_call"),
        Some("tool"),
        Some("tool"),
        true,
        Some("ggml-small.bin"),
        Duration::from_secs(5),
    );

    // Antigravity tool call refused
    let s1 = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Antigravity,
            model: Some("gemini-4-carbon".into()),
            effort: Some("low".into()),
            language: VoiceLanguage::It,
        })
        .await
        .unwrap();
    let err1 = transcriber.transcribe_chunk(s1.session_id, sample_wav(500)).await.unwrap_err();
    assert!(err1.message().contains("tool"));
    let _ = transcriber.cancel_session(s1.session_id).await;

    // Codex tool approval refused
    let s2 = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Codex,
            model: Some("gpt-5.3-codex".into()),
            effort: Some("low".into()),
            language: VoiceLanguage::It,
        })
        .await
        .unwrap();
    let _ = transcriber.transcribe_chunk(s2.session_id, sample_wav(500)).await.unwrap();
    let err2 = transcriber.finish_session(s2.session_id, None).await.unwrap_err();
    assert!(err2.message().contains("tool"));

    // Claude tool_use refused
    let s3 = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Claude,
            model: Some("claude-sonnet-4-6".into()),
            effort: Some("low".into()),
            language: VoiceLanguage::It,
        })
        .await
        .unwrap();
    let _ = transcriber.transcribe_chunk(s3.session_id, sample_wav(500)).await.unwrap();
    let err3 = transcriber.finish_session(s3.session_id, None).await.unwrap_err();
    assert!(err3.message().contains("tool"));
}

#[tokio::test]
async fn timeout_and_cancel_abort_in_flight_work() {
    let temp = TempDir::new().unwrap();
    let (transcriber, _) = build_transcriber(&temp, Some("slow"), None, None, false, None, Duration::from_millis(250));

    let session = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Antigravity,
            model: Some("gemini-4-carbon".into()),
            effort: Some("low".into()),
            language: VoiceLanguage::It,
        })
        .await
        .unwrap();

    let err = transcriber.transcribe_chunk(session.session_id, sample_wav(500)).await.unwrap_err();
    assert!(err.message().contains("timed out"));

    transcriber.cancel_session(session.session_id).await.unwrap();
    // Idempotent second cancel
    transcriber.cancel_session(session.session_id).await.unwrap();
}

#[tokio::test]
async fn expired_sessions_are_purged_by_ttl() {
    let temp = TempDir::new().unwrap();
    let (transcriber, _) = build_transcriber(&temp, Some("ok"), None, None, false, None, Duration::from_secs(5));
    let transcriber = transcriber.with_session_ttl(Duration::from_millis(20));

    let session = transcriber
        .start_session(VoiceSelection {
            provider: SessionProvider::Antigravity,
            model: Some("gemini-4-carbon".into()),
            effort: Some("low".into()),
            language: VoiceLanguage::It,
        })
        .await
        .unwrap();
    tokio::time::sleep(Duration::from_millis(40)).await;

    let err = transcriber.transcribe_chunk(session.session_id, sample_wav(500)).await.unwrap_err();
    assert!(matches!(err, rekall_kernel::RekallError::NotFound(_)));
}
