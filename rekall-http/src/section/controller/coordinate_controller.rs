use axum::extract::{Path, State};
use axum::response::Response;
use axum::routing::{get, put};
use axum::{Json, Router};
use rekall_core::section::CoordinateView;

use crate::section::CoordinateRequest;
use crate::shared::error::ApiResult;
use crate::shared::extract::{uuid, JsonBody, Validator};
use crate::shared::{created, no_content};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/projects/{id}/coordinates", get(list).post(create))
        .route("/api/coordinates/{id}", put(update).delete(delete))
}

async fn list(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<CoordinateView>>> {
    Ok(Json(state.coordinates.list(uuid("id", &id)?).await?))
}

async fn create(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<CoordinateRequest>) -> ApiResult<Response> {
    let project_id = uuid("id", &id)?;
    Validator::new()
        .not_blank("sectionId", request.section_id.as_deref())
        .not_blank("name", request.name.as_deref())
        .not_blank("address", request.address.as_deref())
        .finish()?;
    Ok(created(state.coordinates.create(project_id, request.into()).await?))
}

async fn update(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<CoordinateRequest>) -> ApiResult<Json<CoordinateView>> {
    let id = uuid("id", &id)?;
    Ok(Json(state.coordinates.update(id, request.into()).await?))
}

async fn delete(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Response> {
    state.coordinates.delete(uuid("id", &id)?).await?;
    Ok(no_content())
}
