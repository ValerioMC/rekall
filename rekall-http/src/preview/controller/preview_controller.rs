use axum::extract::{Path, State};
use axum::response::Response;
use axum::routing::get;
use axum::{Json, Router};

use crate::preview::response::preview_session_response::PreviewSessionResponse;
use crate::shared::extract::uuid;
use crate::shared::{no_content, ApiResult};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/previews", get(list))
        .route("/api/tasks/{id}/preview", get(get_for_task).delete(stop))
}

async fn list(State(state): State<ApiState>) -> Json<Vec<PreviewSessionResponse>> {
    Json(state.previews.list().into_iter().map(PreviewSessionResponse::from).collect())
}

async fn get_for_task(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Option<PreviewSessionResponse>>> {
    let task_id = uuid("id", &id)?;
    Ok(Json(state.previews.get(task_id).await?.map(PreviewSessionResponse::from)))
}

async fn stop(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Response> {
    let task_id = uuid("id", &id)?;
    state.previews.stop(task_id).await?;
    Ok(no_content())
}
