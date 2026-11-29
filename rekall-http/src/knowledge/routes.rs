use axum::Router;

use super::controller::{knowledge_change_controller, knowledge_coverage_controller, knowledge_version_controller};
use crate::ApiState;

/// Every route of this domain.
pub fn routes() -> Router<ApiState> {
    Router::new()
        .merge(knowledge_change_controller::routes())
        .merge(knowledge_coverage_controller::routes())
        .merge(knowledge_version_controller::routes())
}
