use axum::extract::{Path, State};
use axum::response::Response;
use axum::routing::{get, put};
use axum::{Json, Router};
use rekall_console::principle::PrincipleSetView;

use crate::principle::{PrincipleSetParentRequest, PrincipleSetRequest};
use crate::shared::error::ApiResult;
use crate::shared::extract::{uuid, JsonBody, Validator};
use crate::shared::{created, no_content};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/principle-sets", get(list).post(create))
        .route("/api/principle-sets/{id}", put(update).delete(delete))
        .route("/api/principle-sets/{id}/parent", put(move_under))
}

async fn list(State(state): State<ApiState>) -> ApiResult<Json<Vec<PrincipleSetView>>> {
    Ok(Json(state.principle_sets.list().await?))
}

async fn create(State(state): State<ApiState>, JsonBody(request): JsonBody<PrincipleSetRequest>) -> ApiResult<Response> {
    Validator::new().not_blank("name", request.name.as_deref()).finish()?;
    Ok(created(state.principle_sets.create(request.into()).await?))
}

async fn update(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleSetRequest>) -> ApiResult<Json<PrincipleSetView>> {
    Ok(Json(state.principle_sets.update(uuid("id", &id)?, request.into()).await?))
}

async fn move_under(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleSetParentRequest>) -> ApiResult<Json<PrincipleSetView>> {
    Ok(Json(state.principle_sets.move_under(uuid("id", &id)?, request.parent_id).await?))
}

async fn delete(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Response> {
    state.principle_sets.delete(uuid("id", &id)?).await?;
    Ok(no_content())
}
