use axum::extract::{Path, State};
use axum::routing::get;
use axum::{Json, Router};
use rekall_core::knowledge::KnowledgeCoverageView;

use crate::shared::error::ApiResult;
use crate::shared::extract::uuid;
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new().route("/api/projects/{id}/knowledge/coverage", get(of_project))
}

async fn of_project(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<KnowledgeCoverageView>> {
    Ok(Json(state.knowledge_coverage.of_project(uuid("id", &id)?).await?))
}
