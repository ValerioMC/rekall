use axum::Router;

use super::controller::{principle_controller, principle_set_controller, principle_topic_controller, project_principle_controller};
use crate::ApiState;

/// Every route of this domain.
pub fn routes() -> Router<ApiState> {
    Router::new()
        .merge(principle_set_controller::routes())
        .merge(principle_topic_controller::routes())
        .merge(principle_controller::routes())
        .merge(project_principle_controller::routes())
}
