//! A row whose `updated_at` moves only when one of its values does, and that is validated before
//! every update. `crate::repository::update_if_changed` is the one write that uses it.

use rekall_kernel::{Instant, RekallError};

pub trait Stamped {
    fn stamp(&mut self, now: Instant);

    fn validate_update(&self) -> Result<(), RekallError>;
}

/// Implements `Stamped` for entity modules whose `Model` has `updated_at` and `validate()`.
macro_rules! stamped {
    ($($entity:ident),+ $(,)?) => {$(
        impl Stamped for crate::$entity::Model {
            fn stamp(&mut self, now: Instant) {
                self.updated_at = now;
            }

            fn validate_update(&self) -> Result<(), RekallError> {
                self.validate()
            }
        }
    )+};
}

stamped!(company, project, task, task_step, document, task_deviation, task_decision, task_feedback, wrapup, tag, project_section, section_context, section_coordinate, knowledge_change, project_component, done_check, step_link, external_connection, project_connection, security_advisory, vulnerability_exposure, scan_scope, deployment_graph, telemetry_setting, developer_profile, walkthrough_note, principle_set, principle, principle_topic);
