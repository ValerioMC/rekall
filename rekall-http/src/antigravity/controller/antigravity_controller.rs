use axum::extract::{Query, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use rekall_core::antigravity::{AntigravityModel, AntigravitySetup, AntigravityUsage};
use serde::Deserialize;

use crate::{shared::ApiError, ApiState};

pub(crate) fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/antigravity/models", get(models))
        .route("/api/antigravity/usage", get(usage))
        .route("/api/settings/antigravity", get(setup))
        .route("/api/settings/antigravity/install", post(install))
}

async fn models(State(state): State<ApiState>) -> Result<Json<Vec<AntigravityModel>>, ApiError> {
    Ok(Json(state.antigravity.models().await?))
}

#[derive(Deserialize)]
struct UsageQuery {
    #[serde(default)]
    refresh: bool,
}

async fn usage(State(state): State<ApiState>, Query(query): Query<UsageQuery>) -> Json<AntigravityUsage> {
    Json(state.antigravity.usage(query.refresh).await)
}

async fn setup(State(state): State<ApiState>) -> Result<Json<AntigravitySetup>, ApiError> {
    Ok(Json(state.antigravity.setup().await?))
}

async fn install(State(state): State<ApiState>) -> Result<Json<AntigravitySetup>, ApiError> {
    Ok(Json(state.antigravity.install().await?))
}
