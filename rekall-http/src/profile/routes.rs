use axum::Router;

use super::controller::developer_profile_controller;
use crate::ApiState;

/// Every route of this domain.
pub fn routes() -> Router<ApiState> {
    Router::new().merge(developer_profile_controller::routes())
}
