use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use rekall_core::profile::DeveloperProfileView;

use crate::profile::DeveloperProfileRequest;
use crate::shared::error::ApiResult;
use crate::shared::extract::JsonBody;
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new().route("/api/developer-profile", get(profile).put(save))
}

async fn profile(State(state): State<ApiState>) -> ApiResult<Json<DeveloperProfileView>> {
    Ok(Json(state.developer_profile.read().await?))
}

async fn save(State(state): State<ApiState>, JsonBody(request): JsonBody<DeveloperProfileRequest>) -> ApiResult<Json<DeveloperProfileView>> {
    Ok(Json(state.developer_profile.save(request.into()).await?))
}
