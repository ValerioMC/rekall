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
        .route("/api/knowledge-changes/{id}/keep", post(keep))
        .route("/api/knowledge-changes/{id}/revert", post(revert))
        .route("/api/knowledge-changes/{id}/reapply", post(reapply))
        .route("/api/knowledge-runs/{id}/apply", post(apply_run))
        .route("/api/knowledge-runs/{id}/reject", post(reject_run))
        .route("/api/knowledge-runs/{id}/keep", post(keep_run))
        .route("/api/knowledge-runs/{id}/revert", post(revert_run))
        .route("/api/knowledge-runs/{id}/reapply", post(reapply_run))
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

async fn keep(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_trials.keep(uuid("id", &id)?).await?))
}

async fn revert(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_trials.revert(uuid("id", &id)?).await?))
}

async fn reapply(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_trials.reapply(uuid("id", &id)?).await?))
}

async fn apply_run(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_decisions.accept_run(uuid("id", &id)?).await?))
}

async fn reject_run(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_decisions.reject_run(uuid("id", &id)?).await?))
}

async fn keep_run(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_trials.keep_run(uuid("id", &id)?).await?))
}

async fn revert_run(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_trials.revert_run(uuid("id", &id)?).await?))
}

async fn reapply_run(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<KnowledgeChangeView>>> {
    Ok(Json(state.knowledge_trials.reapply_run(uuid("id", &id)?).await?))
}
