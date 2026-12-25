use axum::extract::{Path, State};
use axum::response::Response;
use axum::routing::{post, put};
use axum::{Json, Router};
use rekall_console::principle::PrincipleRecordView;

use crate::principle::PrincipleRequest;
use crate::shared::error::ApiResult;
use crate::shared::extract::{uuid, JsonBody, Validator};
use crate::shared::{created, no_content};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/principle-sets/{id}/principles", post(create_in_set))
        .route("/api/principles/{id}", put(update).delete(delete))
}

async fn create_in_set(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleRequest>) -> ApiResult<Response> {
    let set_id = uuid("id", &id)?;
    Validator::new().not_blank("title", request.title.as_deref()).not_null("topicId", &request.topic_id).finish()?;
    Ok(created(state.principles.create_in_set(set_id, request.into()).await?))
}

async fn update(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleRequest>) -> ApiResult<Json<PrincipleRecordView>> {
    Ok(Json(state.principles.update(uuid("id", &id)?, request.into()).await?))
}

async fn delete(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Response> {
    state.principles.delete(uuid("id", &id)?).await?;
    Ok(no_content())
}
