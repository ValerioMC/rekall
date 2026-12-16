use axum::extract::{Path, State};
use axum::response::Response;
use axum::routing::{get, post};
use axum::{Json, Router};

use crate::preview::request::preview_comment_request::PreviewCommentRequest;
use crate::preview::request::start_preview_request::StartPreviewRequest;
use crate::preview::response::preview_comment_response::PreviewCommentResponse;
use crate::preview::response::preview_session_response::PreviewSessionResponse;
use crate::shared::extract::{uuid, JsonBody};
use crate::shared::{no_content, ApiResult};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/previews", get(list))
        .route("/api/tasks/{id}/preview", get(get_for_task).post(start).delete(stop))
        .route("/api/tasks/{id}/preview/comments", post(submit_comment))
}

async fn list(State(state): State<ApiState>) -> Json<Vec<PreviewSessionResponse>> {
    Json(state.previews.list().into_iter().map(PreviewSessionResponse::from).collect())
}

async fn get_for_task(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Option<PreviewSessionResponse>>> {
    let task_id = uuid("id", &id)?;
    Ok(Json(state.previews.get(task_id).map(PreviewSessionResponse::from)))
}

async fn start(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    JsonBody(request): JsonBody<StartPreviewRequest>,
) -> ApiResult<Json<PreviewSessionResponse>> {
    let task_id = uuid("id", &id)?;
    let session = state.previews.start(task_id, request.into_command()?).await?;
    Ok(Json(PreviewSessionResponse::from(session)))
}

async fn stop(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Response> {
    let task_id = uuid("id", &id)?;
    state.previews.stop(task_id).await?;
    Ok(no_content())
}

async fn submit_comment(
    State(state): State<ApiState>,
    Path(id): Path<String>,
    JsonBody(request): JsonBody<PreviewCommentRequest>,
) -> ApiResult<Json<PreviewCommentResponse>> {
    let task_id = uuid("id", &id)?;
    let outcome = state.previews.submit_comment(task_id, request.into_command()?)?;
    Ok(Json(PreviewCommentResponse::from(outcome)))
}
