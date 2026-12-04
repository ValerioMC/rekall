use axum::extract::{Query, State};
use axum::routing::get;
use axum::{Json, Router};
use rekall_core::context_fill::ContextFillView;

use crate::context_fill::ContextFillQuery;
use crate::shared::error::ApiResult;
use crate::shared::extract::{required, uuid};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new().route("/api/context-fill", get(list))
}

async fn list(State(state): State<ApiState>, Query(query): Query<ContextFillQuery>) -> ApiResult<Json<Vec<ContextFillView>>> {
    let task_id = uuid("taskId", &required(query.task_id)?)?;
    Ok(Json(state.context_fills.for_task(task_id).await?))
}
