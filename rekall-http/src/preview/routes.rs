use axum::Router;

use super::controller::preview_controller;
use crate::ApiState;

pub(crate) fn routes() -> Router<ApiState> {
    preview_controller::routes()
}
