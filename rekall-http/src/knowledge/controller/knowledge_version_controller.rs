use axum::extract::{Path, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use rekall_console::knowledge::KnowledgeVersionView;

use crate::shared::error::ApiResult;
use crate::shared::extract::uuid;
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/knowledge/records/{record_id}/versions", get(list))
        .route("/api/knowledge-versions/{id}/restore", post(restore))
}

async fn list(State(state): State<ApiState>, Path(record_id): Path<String>) -> ApiResult<Json<Vec<KnowledgeVersionView>>> {
    Ok(Json(state.knowledge_versions.list(uuid("recordId", &record_id)?).await?))
}

async fn restore(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<KnowledgeVersionView>> {
    Ok(Json(state.knowledge_versions.restore(uuid("id", &id)?).await?))
}
