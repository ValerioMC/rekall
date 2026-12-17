use axum::Router;

use crate::voice::controller::voice_controller;
use crate::ApiState;

pub fn routes() -> Router<ApiState> {
    voice_controller::routes()
}
