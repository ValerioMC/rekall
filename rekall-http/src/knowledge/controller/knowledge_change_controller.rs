use axum::extract::{Path, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use rekall_console::knowledge::{KnowledgeChangesView, PendingCountView};
use rekall_core::knowledge::KnowledgeChangeView;

use crate::shared::error::ApiResult;
use crate::shared::extract::uuid;
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/projects/{id}/knowledge/changes", get(list))
        .route("/api/knowledge/pending-counts", get(pending_counts))
        .route("/api/knowledge-changes/{id}/accept", post(accept))
        .route("/api/knowledge-changes/{id}/reject", post(reject))
        .route("/api/projects/{id}/knowledge/changes/accept-all", post(accept_all))
        .route("/api/projects/{id}/knowledge/changes/reject-all", post(reject_all))
}

async fn list(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<KnowledgeChangesView>> {
    Ok(Json(state.knowledge_changes.list(uuid("id", &id)?).await?))
}

async fn pending_counts(State(state): State<ApiState>) -> ApiResult<Json<Vec<PendingCountView>>> {
    Ok(Json(state.knowledge_changes.pending_counts().await?))
}

async fn accept(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<KnowledgeChangeView>> {
    Ok(Json(state.knowledge_decisions.accept(uuid("id", &id)?).await?))
}

async fn reject(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<KnowledgeChangeView>> {
    Ok(Json(state.knowledge_decisions.reject(uuid("id", &id)?).await?))
}

async fn accept_all(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_decisions.accept_all(uuid("id", &id)?).await?))
}

async fn reject_all(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_decisions.reject_all(uuid("id", &id)?).await?))
}
