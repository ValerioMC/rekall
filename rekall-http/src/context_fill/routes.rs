use axum::Router;

use super::controller::context_fill_controller;
use crate::ApiState;

/// Every route of this domain.
pub fn routes() -> Router<ApiState> {
    Router::new().merge(context_fill_controller::routes())
}
