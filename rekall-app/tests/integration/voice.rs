//! Local HTTP API for voice dictation options and ephemeral live dictation sessions.

mod support;

use std::sync::Arc;

use rekall_app::StartOptions;
use rekall_core::voice::{
    LocalAsrStatus, ScriptedVoiceTranscriber, VoiceChunkResult, VoiceEffortOption, VoiceFinishResult,
    VoiceLanguage, VoiceLanguageOption, VoiceMode, VoiceModelOption, VoiceOptions, VoiceUnavailableReason,
    MAX_VOICE_CHUNK_BYTES,
};
use rekall_kernel::Id;
use rekall_store::SessionProvider;
use serde_json::{json, Value};
use support::{app_with, App};

fn pcm_wav(duration_ms: u32) -> Vec<u8> {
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
    bytes.extend_from_slice(&(sample_rate * 2).to_le_bytes());
    bytes.extend_from_slice(&2u16.to_le_bytes());
    bytes.extend_from_slice(&16u16.to_le_bytes());
    bytes.extend_from_slice(b"data");
    bytes.extend_from_slice(&data_size.to_le_bytes());
    bytes.resize(44 + data_size as usize, 0u8);
    bytes
}

fn scripted_with_defaults() -> Arc<ScriptedVoiceTranscriber> {
    let port = Arc::new(ScriptedVoiceTranscriber::new());
    port.set_options(
        SessionProvider::Antigravity,
        None,
        VoiceOptions {
            provider: SessionProvider::Antigravity,
            mode: VoiceMode::DirectAudio,
            available: true,
            unavailable_reason: None,
            unavailable_message: None,
            models: vec![VoiceModelOption { id: "gemini-4-carbon".into(), display_name: "Gemini 4 Carbon".into() }],
            selected_model: Some("gemini-4-carbon".into()),
            efforts: vec![
                VoiceEffortOption { id: "low".into(), label: "Low".into() },
                VoiceEffortOption { id: "high".into(), label: "High".into() },
            ],
            default_effort: Some("low".into()),
            languages: VoiceLanguageOption::catalog(),
            local_asr: None,
        },
    );
    port.set_options(
        SessionProvider::Codex,
        None,
        VoiceOptions {
            provider: SessionProvider::Codex,
            mode: VoiceMode::LocalAsrWithRefinement,
            available: true,
            unavailable_reason: None,
            unavailable_message: None,
            models: vec![VoiceModelOption { id: "gpt-5.3-codex".into(), display_name: "GPT-5.3 Codex".into() }],
            selected_model: Some("gpt-5.3-codex".into()),
            efforts: vec![
                VoiceEffortOption { id: "low".into(), label: "Low".into() },
                VoiceEffortOption { id: "medium".into(), label: "Medium".into() },
            ],
            default_effort: Some("low".into()),
            languages: VoiceLanguageOption::catalog(),
            local_asr: Some(LocalAsrStatus {
                binary_found: true,
                model_name: Some("ggml-small.bin".into()),
                expected_model_dir: "/tmp/voice".into(),
                install_hint: "Install whisper-cpp".into(),
            }),
        },
    );
    port.set_options(
        SessionProvider::Claude,
        None,
        VoiceOptions {
            provider: SessionProvider::Claude,
            mode: VoiceMode::LocalAsrWithRefinement,
            available: false,
            unavailable_reason: Some(VoiceUnavailableReason::LocalPrerequisiteMissing),
            unavailable_message: Some("Local `whisper-cli` was not found in PATH.".into()),
            models: vec![VoiceModelOption { id: "claude-sonnet-4-6".into(), display_name: "Claude Sonnet 4.6".into() }],
            selected_model: Some("claude-sonnet-4-6".into()),
            efforts: vec![VoiceEffortOption { id: "low".into(), label: "Low".into() }],
            default_effort: Some("low".into()),
            languages: VoiceLanguageOption::catalog(),
            local_asr: Some(LocalAsrStatus {
                binary_found: false,
                model_name: None,
                expected_model_dir: "/tmp/voice".into(),
                install_hint: "Install whisper-cpp".into(),
            }),
        },
    );
    port
}

async fn voice_app(port: Arc<ScriptedVoiceTranscriber>) -> App {
    app_with(&[], StartOptions { no_restart: true, voice: Some(port), ..StartOptions::default() }).await
}

#[tokio::test]
async fn options_cover_all_three_providers_languages_and_distinct_unavailability() {
    let port = scripted_with_defaults();
    let app = voice_app(port).await;

    let agy = app.get("/api/voice/options?provider=ANTIGRAVITY").await;
    assert_eq!(agy.status, 200, "{}", agy.text);
    assert_eq!(agy.body["available"], true);
    assert_eq!(agy.body["mode"], "direct_audio");
    assert_eq!(agy.body["defaultEffort"], "low");
    assert!(agy.body["languages"].as_array().unwrap().iter().any(|l| l["code"] == "auto"));
    assert!(agy.body["languages"].as_array().unwrap().iter().any(|l| l["code"] == "it"));

    let codex = app.get("/api/voice/options?provider=CODEX&model=gpt-5.3-codex").await;
    assert_eq!(codex.status, 200, "{}", codex.text);
    assert_eq!(codex.body["mode"], "local_asr_with_refinement");
    assert_eq!(codex.body["localAsr"]["modelName"], "ggml-small.bin");

    let claude = app.get("/api/voice/options?provider=CLAUDE").await;
    assert_eq!(claude.status, 200, "{}", claude.text);
    assert_eq!(claude.body["available"], false);
    assert_eq!(claude.body["unavailableReason"], "local_prerequisite_missing");

    let bad = app.get("/api/voice/options?provider=UNKNOWN").await;
    assert_eq!(bad.status, 400);

    app.stop().await;
}

#[tokio::test]
async fn session_chunks_and_finish_propagate_selection_and_leave_catalog_untouched() {
    let port = scripted_with_defaults();
    port.push_chunk_reply(Ok(VoiceChunkResult {
        text: "verificare il frontend".into(),
        detected_language: Some(VoiceLanguage::It),
        sequence: 1,
    }));
    port.push_chunk_reply(Ok(VoiceChunkResult {
        text: "con effort basso".into(),
        detected_language: Some(VoiceLanguage::It),
        sequence: 2,
    }));
    port.push_finish_reply(Ok(VoiceFinishResult {
        text: "Verificare il frontend con effort basso.".into(),
        detected_language: Some(VoiceLanguage::It),
        formatting_applied: Some(true),
    }));
    let app = voice_app(port.clone()).await;

    let started = app
        .post(
            "/api/voice/sessions",
            json!({
                "provider": "CODEX",
                "model": "gpt-5.3-codex",
                "effort": "low",
                "language": "auto"
            }),
        )
        .await;
    assert_eq!(started.status, 201, "{}", started.text);
    let session_id = started.str("sessionId");
    assert_eq!(started.body["mode"], "local_asr_with_refinement");
    assert_eq!(started.body["language"], "auto");

    let selections = port.started_selections();
    assert_eq!(selections.len(), 1);
    assert_eq!(selections[0].provider, SessionProvider::Codex);
    assert_eq!(selections[0].model.as_deref(), Some("gpt-5.3-codex"));
    assert_eq!(selections[0].effort.as_deref(), Some("low"));
    assert_eq!(selections[0].language, VoiceLanguage::Auto);

    let chunk1 = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{session_id}/chunks")))
        .header("content-type", "audio/wav")
        .body(pcm_wav(1000))
        .send()
        .await
        .unwrap();
    assert_eq!(chunk1.status(), 200);
    let c1_json: Value = chunk1.json().await.unwrap();
    assert_eq!(c1_json["text"], "verificare il frontend");
    assert_eq!(c1_json["detectedLanguage"], "it");
    assert_eq!(c1_json["sequence"], 1);

    let chunk2 = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{session_id}/chunks")))
        .header("content-type", "audio/wav")
        .body(pcm_wav(1000))
        .send()
        .await
        .unwrap();
    assert_eq!(chunk2.status(), 200);
    let c2_json: Value = chunk2.json().await.unwrap();
    assert_eq!(c2_json["sequence"], 2);

    let finished = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{session_id}/finish")))
        .send()
        .await
        .unwrap();
    assert_eq!(finished.status(), 200);
    let fin_json: Value = finished.json().await.unwrap();
    assert_eq!(fin_json["text"], "Verificare il frontend con effort basso.");
    assert_eq!(fin_json["detectedLanguage"], "it");
    assert_eq!(fin_json["formattingApplied"], true);

    // No tasks or companies were created by voice sessions.
    let companies = app.get("/api/companies").await;
    assert_eq!(companies.status, 200);
    assert!(companies.list().is_empty());

    // Delete on an already-closed session is idempotent (204).
    let deleted = app.delete(&format!("/api/voice/sessions/{session_id}")).await;
    assert_eq!(deleted.status, 204);

    app.stop().await;
}

#[tokio::test]
async fn rejects_bad_selection_bad_wav_missing_session_oversize_and_cumulative_limit() {
    let port = scripted_with_defaults();
    let app = voice_app(port).await;

    // Crossed provider/model combination -> 400
    let bad_model = app
        .post(
            "/api/voice/sessions",
            json!({
                "provider": "ANTIGRAVITY",
                "model": "gpt-5.3-codex",
                "language": "it"
            }),
        )
        .await;
    assert_eq!(bad_model.status, 400);

    // Invalid language -> 400
    let bad_lang = app
        .post(
            "/api/voice/sessions",
            json!({
                "provider": "ANTIGRAVITY",
                "model": "gemini-4-carbon",
                "language": "klingon"
            }),
        )
        .await;
    assert_eq!(bad_lang.status, 400);

    // Unknown session -> 404
    let missing_id = Id::random();
    let missing = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{missing_id}/chunks")))
        .header("content-type", "audio/wav")
        .body(pcm_wav(1000))
        .send()
        .await
        .unwrap();
    assert_eq!(missing.status(), 404);

    // Open a valid session to test WAV errors, 413 oversize, and 60s cumulative limit.
    let started = app
        .post(
            "/api/voice/sessions",
            json!({ "provider": "ANTIGRAVITY", "model": "gemini-4-carbon", "effort": "low", "language": "it" }),
        )
        .await;
    assert_eq!(started.status, 201);
    let session_id = started.str("sessionId");

    // Wrong Content-Type -> 400
    let bad_ct = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{session_id}/chunks")))
        .header("content-type", "application/octet-stream")
        .body(pcm_wav(1000))
        .send()
        .await
        .unwrap();
    assert_eq!(bad_ct.status(), 400);

    // Malformed WAV -> 400
    let bad_wav = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{session_id}/chunks")))
        .header("content-type", "audio/wav")
        .body(b"not-a-wav-file".to_vec())
        .send()
        .await
        .unwrap();
    assert_eq!(bad_wav.status(), 400);

    // Oversize > 2 MiB -> 413
    let oversize = vec![0u8; MAX_VOICE_CHUNK_BYTES + 16];
    let too_big = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{session_id}/chunks")))
        .header("content-type", "audio/wav")
        .body(oversize)
        .send()
        .await
        .unwrap();
    assert_eq!(too_big.status(), 413);

    // Exceed 60s cumulative duration (4 x 15s ok, 5th -> 400)
    for _ in 0..4 {
        let ok = app
            .client
            .post(app.url(&format!("/api/voice/sessions/{session_id}/chunks")))
            .header("content-type", "audio/wav")
            .body(pcm_wav(15_000))
            .send()
            .await
            .unwrap();
        assert_eq!(ok.status(), 200);
    }
    let over_limit = app
        .client
        .post(app.url(&format!("/api/voice/sessions/{session_id}/chunks")))
        .header("content-type", "audio/wav")
        .body(pcm_wav(1_000))
        .send()
        .await
        .unwrap();
    assert_eq!(over_limit.status(), 400);

    app.stop().await;
}
