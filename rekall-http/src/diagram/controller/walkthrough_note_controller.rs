use axum::extract::{Path, State};
use axum::response::Response;
use axum::routing::{get, put};
use axum::{Json, Router};
use rekall_console::diagram::AddWalkthroughNote;
use rekall_core::diagram::WalkthroughNoteView;

use crate::diagram::WalkthroughNoteRequest;
use crate::shared::error::ApiResult;
use crate::shared::extract::{present, uuid, JsonBody, Validator};
use crate::shared::{created, no_content};
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    Router::new()
        .route("/api/diagrams/{id}/notes", get(list).post(add))
        .route("/api/diagrams/{id}/notes/{noteId}", put(edit).delete(remove))
}

async fn list(State(state): State<ApiState>, Path(id): Path<String>) -> ApiResult<Json<Vec<WalkthroughNoteView>>> {
    Ok(Json(state.walkthrough_notes.list(uuid("id", &id)?).await?))
}

async fn add(State(state): State<ApiState>, Path(id): Path<String>, JsonBody(request): JsonBody<WalkthroughNoteRequest>) -> ApiResult<Response> {
    let diagram_id = uuid("id", &id)?;
    Validator::new()
        .not_null("sheet", &request.sheet)
        .not_blank("message", request.message.as_deref())
        .not_blank("body", request.body.as_deref())
        .finish()?;
    let note = AddWalkthroughNote { sheet: present("sheet", request.sheet)?, message: present("message", request.message)?, body: present("body", request.body)? };
    Ok(created(state.walkthrough_note_catalog.add(diagram_id, note).await?))
}

async fn edit(State(state): State<ApiState>, Path((id, note_id)): Path<(String, String)>, JsonBody(request): JsonBody<WalkthroughNoteRequest>) -> ApiResult<Json<WalkthroughNoteView>> {
    let (diagram_id, note_id) = (uuid("id", &id)?, uuid("noteId", &note_id)?);
    Validator::new().not_blank("body", request.body.as_deref()).finish()?;
    let body = present("body", request.body)?;
    Ok(Json(state.walkthrough_note_catalog.edit(diagram_id, note_id, &body).await?))
}

async fn remove(State(state): State<ApiState>, Path((id, note_id)): Path<(String, String)>) -> ApiResult<Response> {
    state.walkthrough_note_catalog.remove(uuid("id", &id)?, uuid("noteId", &note_id)?).await?;
    Ok(no_content())
}
