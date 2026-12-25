use axum::extract::{Path, State};
use axum::http::{header, HeaderValue};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, put};
use axum::{Json, Router};
use rekall_console::principle::ProjectPrinciplesView;

use crate::principle::{PrincipleChoiceRequest, PrincipleRequest};
use crate::shared::created;
use crate::shared::error::ApiResult;
use crate::shared::extract::{uuid, JsonBody, Validator};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/projects/{id}/principles", get(read).post(create_own))
        .route("/api/projects/{id}/principles/adoption", put(replace_choice))
        .route("/api/projects/{id}/principles/file", get(download))
}

async fn read(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<ProjectPrinciplesView>> {
    Ok(Json(state.principle_adoption.of_project(uuid("id", &id)?).await?))
}

async fn create_own(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleRequest>) -> ApiResult<Response> {
    let project_id = uuid("id", &id)?;
    Validator::new().not_blank("title", request.title.as_deref()).not_null("topicId", &request.topic_id).finish()?;
    Ok(created(state.principles.create_in_project(project_id, request.into()).await?))
}

async fn replace_choice(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleChoiceRequest>) -> ApiResult<Json<ProjectPrinciplesView>> {
    Ok(Json(state.principle_adoption.replace(uuid("id", &id)?, request.into()).await?))
}

async fn download(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Response> {
    let file = state.principle_export.export(uuid("id", &id)?).await?;
    let mut response = file.text.into_response();
    let headers = response.headers_mut();
    headers.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/json"));
    if let Ok(value) = HeaderValue::from_str(&format!("attachment; filename=\"{}\"", file.file_name)) {
        headers.insert(header::CONTENT_DISPOSITION, value);
    }
    Ok(response)
}
