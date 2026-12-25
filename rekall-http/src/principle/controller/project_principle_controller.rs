use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::{header, HeaderValue};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use rekall_console::principle::{PrincipleImportPreviewView, PrincipleImportView, ProjectPrinciplesView};

use crate::principle::{PrincipleChoiceRequest, PrincipleImportPreviewRequest, PrincipleImportRequest, PrincipleRequest};
use crate::shared::created;
use crate::shared::error::ApiResult;
use crate::shared::extract::{present, uuid, JsonBody, Validator};
use crate::ApiState;

const MAX_IMPORT_BYTES: usize = 16 * 1024 * 1024;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/projects/{id}/principles/import/preview", post(preview_import))
        .route("/api/projects/{id}/principles/import", post(import))
        .layer(DefaultBodyLimit::max(MAX_IMPORT_BYTES))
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

async fn preview_import(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleImportPreviewRequest>) -> ApiResult<Json<PrincipleImportPreviewView>> {
    let file = present("file", request.file)?;
    Ok(Json(state.principle_import.preview(uuid("id", &id)?, &file).await?))
}

async fn import(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<PrincipleImportRequest>) -> ApiResult<Json<PrincipleImportView>> {
    Ok(Json(state.principle_import.import(uuid("id", &id)?, request.try_into()?).await?))
}
