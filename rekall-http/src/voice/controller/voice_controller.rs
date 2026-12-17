use axum::body::Bytes;
use axum::extract::rejection::BytesRejection;
use axum::extract::{DefaultBodyLimit, Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use rekall_console::voice::{
    FinishVoiceSessionCommand, StartVoiceSessionCommand, TranscribeVoiceChunkCommand, MAX_VOICE_CHUNK_BYTES,
};
use rekall_kernel::{Id, RekallError};
use rekall_store::SessionProvider;

use crate::shared::error::{ApiError, ApiResult};
use crate::shared::extract::{present, JsonBody, Validator};
use crate::shared::{created, no_content};
use crate::voice::request::{StartVoiceSessionRequest, VoiceOptionsQuery};
use crate::voice::response::{
    VoiceChunkResponse, VoiceFinishResponse, VoiceOptionsResponse, VoiceSessionResponse,
};
use crate::ApiState;

pub(crate) fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/voice/options", get(options))
        .route("/api/voice/sessions", post(start_session))
        .route(
            "/api/voice/sessions/{id}/chunks",
            post(transcribe_chunk).layer(DefaultBodyLimit::max(MAX_VOICE_CHUNK_BYTES)),
        )
        .route(
            "/api/voice/sessions/{id}/finish",
            post(finish_session).layer(DefaultBodyLimit::max(MAX_VOICE_CHUNK_BYTES)),
        )
        .route("/api/voice/sessions/{id}", delete(cancel_session))
}

async fn options(
    State(state): State<ApiState>,
    Query(query): Query<VoiceOptionsQuery>,
) -> ApiResult<Json<VoiceOptionsResponse>> {
    Validator::new().not_blank("provider", query.provider.as_deref()).finish()?;
    let provider = parse_provider(&present("provider", query.provider)?)?;
    let view = state.voice.options(provider, query.model.as_deref()).await?;
    Ok(Json(VoiceOptionsResponse::from(view)))
}

async fn start_session(
    State(state): State<ApiState>,
    JsonBody(request): JsonBody<StartVoiceSessionRequest>,
) -> ApiResult<Response> {
    Validator::new().not_blank("provider", request.provider.as_deref()).finish()?;
    let provider = parse_provider(&present("provider", request.provider)?)?;
    let command = StartVoiceSessionCommand {
        provider,
        model: request.model,
        effort: request.effort,
        language: request.language,
    };
    let view = state.voice.start_session(command).await?;
    Ok(created(VoiceSessionResponse::from(view)))
}

async fn transcribe_chunk(
    State(state): State<ApiState>,
    Path(id): Path<Id>,
    headers: HeaderMap,
    body: Result<Bytes, BytesRejection>,
) -> ApiResult<Json<VoiceChunkResponse>> {
    require_audio_wav(&headers)?;
    let bytes = body.map_err(refused_body)?;
    let view = state
        .voice
        .transcribe_chunk(TranscribeVoiceChunkCommand { session_id: id, wav_bytes: bytes.into() })
        .await?;
    Ok(Json(VoiceChunkResponse::from(view)))
}

async fn finish_session(
    State(state): State<ApiState>,
    Path(id): Path<Id>,
    headers: HeaderMap,
    body: Result<Bytes, BytesRejection>,
) -> ApiResult<Json<VoiceFinishResponse>> {
    let bytes = body.map_err(refused_body)?;
    let final_wav_bytes = if bytes.is_empty() {
        None
    } else {
        require_audio_wav(&headers)?;
        Some(bytes.into())
    };
    let view = state
        .voice
        .finish_session(FinishVoiceSessionCommand { session_id: id, final_wav_bytes })
        .await?;
    Ok(Json(VoiceFinishResponse::from(view)))
}

async fn cancel_session(State(state): State<ApiState>, Path(id): Path<Id>) -> ApiResult<Response> {
    state.voice.cancel_session(id).await?;
    Ok(no_content())
}

fn parse_provider(raw: &str) -> Result<SessionProvider, ApiError> {
    match raw.trim().to_ascii_uppercase().as_str() {
        "CLAUDE" => Ok(SessionProvider::Claude),
        "CODEX" => Ok(SessionProvider::Codex),
        "ANTIGRAVITY" => Ok(SessionProvider::Antigravity),
        other => Err(RekallError::illegal(format!("Unknown voice provider: '{other}'.")).into()),
    }
}

fn require_audio_wav(headers: &HeaderMap) -> Result<(), ApiError> {
    let content_type = headers
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    let media_type = content_type.split(';').next().unwrap_or("").trim();
    if media_type.eq_ignore_ascii_case("audio/wav") {
        Ok(())
    } else {
        Err(RekallError::illegal("Expected Content-Type: audio/wav.").into())
    }
}

fn refused_body(rejection: BytesRejection) -> ApiError {
    if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
        return ApiError::Framework(StatusCode::PAYLOAD_TOO_LARGE);
    }
    ApiError::Unreadable(rejection.body_text())
}
