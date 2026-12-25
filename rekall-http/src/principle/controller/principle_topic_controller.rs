use axum::extract::{Path, Query, State};
use axum::response::Response;
use axum::routing::{get, put};
use axum::{Json, Router};
use rekall_console::principle::PrincipleTopicRecordView;

use crate::principle::{PrincipleTopicDeletionQuery, PrincipleTopicOrderRequest, PrincipleTopicRequest};
use crate::shared::error::ApiResult;
use crate::shared::extract::{uuid, JsonBody, Validator};
use crate::shared::{created, no_content};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/principle-topics", get(list).post(create))
        .route("/api/principle-topics/order", put(reorder))
        .route("/api/principle-topics/{id}", put(update).delete(delete))
}

async fn list(State(state): State<ApiState>) -> ApiResult<Json<Vec<PrincipleTopicRecordView>>> {
    Ok(Json(state.principle_topics.list().await?))
}

async fn create(State(state): State<ApiState>, JsonBody(request): JsonBody<PrincipleTopicRequest>) -> ApiResult<Response> {
    Validator::new().not_blank("name", request.name.as_deref()).finish()?;
    Ok(created(state.principle_topics.create(request.into()).await?))
}

async fn reorder(State(state): State<ApiState>, JsonBody(request): JsonBody<PrincipleTopicOrderRequest>) -> ApiResult<Json<Vec<PrincipleTopicRecordView>>> {
    Ok(Json(state.principle_topics.reorder(request.topic_ids).await?))
}

async fn update(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleTopicRequest>) -> ApiResult<Json<PrincipleTopicRecordView>> {
    Ok(Json(state.principle_topics.update(uuid("id", &id)?, request.into()).await?))
}

async fn delete(State(state): State<ApiState>, Path(id): Path<String>, Query(query): Query<PrincipleTopicDeletionQuery>) -> ApiResult<Response> {
    state.principle_topics.delete(uuid("id", &id)?, query.move_to).await?;
    Ok(no_content())
}
