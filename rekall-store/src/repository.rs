//! One module of query functions per entity, in a folder per domain and re-exported here. Every function takes any connection or
//! transaction, so a service reads inside the transaction it writes in.
//!
//! Case-insensitive comparisons are made in Rust rather than in SQL: SQLite's `LOWER`/`UPPER` and
//! `LIKE` fold ASCII only, and a company called "Ärzte" has to be found as "ärzte".

pub use crate::catalog::{repository::company_repository as company, repository::company_logo_image_repository as company_logo_image, repository::project_repository as project, repository::project_icon_image_repository as project_icon_image};
pub use crate::check::repository::done_check_repository as done_check;
pub use crate::check::repository::done_check_result_repository as done_check_result;
pub use crate::commit::repository::{commit_reference_repository as commit_reference, step_snapshot_repository as step_snapshot};
pub use crate::component::repository::project_component_repository as project_component;
pub use crate::connection::{repository::connection_access_repository as connection_access, repository::connection_company_repository as connection_company, repository::external_connection_repository as external_connection, repository::project_connection_repository as project_connection};
pub use crate::context_fill::repository::context_fill_repository as context_fill;
pub use crate::decision::repository::task_decision_repository as task_decision;
pub use crate::dependency::repository::task_dependency_repository as task_dependency;
pub use crate::deviation::repository::task_deviation_repository as task_deviation;
pub use crate::diagram::repository::diagram_repository as diagram;
pub use crate::diagram::repository::walkthrough_note_repository as walkthrough_note;
pub use crate::export::repository::project_export_repository as project_export;
pub use crate::feedback::repository::task_feedback_repository as task_feedback;
pub use crate::flow::{repository::step_link_repository as step_link, repository::step_visit_repository as step_visit};
pub use crate::graph::{repository::deployment_graph_repository as deployment_graph, repository::graph_route_repository as graph_route, repository::graph_step_repository as graph_step};
pub use crate::inventory::repository::project_dependency_repository as project_dependency;
pub use crate::knowledge::repository::{knowledge_change_repository as knowledge_change, knowledge_coverage_repository as knowledge_coverage, knowledge_version_repository as knowledge_version};
pub use crate::note::repository::document_repository as document;
pub use crate::picture::repository::picture_text_repository as picture_text;
pub use crate::preview::repository::mockup_review_repository as mockup_review;
pub use crate::principle::repository::{principle_repository as principle, principle_set_repository as principle_set, principle_topic_repository as principle_topic, project_principle_exclusion_repository as project_principle_exclusion, project_principle_repository as project_principle, project_principle_set_repository as project_principle_set, task_principle_set_repository as task_principle_set};
pub use crate::profile::repository::developer_profile_repository as developer_profile;
pub use crate::queue::repository::run_queue_repository as run_queue;
pub use crate::section::repository::{project_section_repository as project_section, section_context_repository as section_context, section_coordinate_repository as section_coordinate};
pub use crate::skill::{repository::skill_placement_repository as skill_placement, repository::tag_skill_repository as tag_skill, repository::task_skill_repository as task_skill};
pub use crate::step::repository::task_step_repository as task_step;
pub use crate::tag::repository::tag_repository as tag;
pub use crate::task::repository::task_repository as task;
pub use crate::telemetry::repository::telemetry_setting_repository as telemetry_setting;
pub use crate::tracker::repository::{task_pull_request_repository as task_pull_request, task_tracker_link_repository as task_tracker_link, tracker_picture_repository as tracker_picture};
pub use crate::timeentry::repository::time_entry_repository as time_entry;
pub use crate::token::{repository::token_usage_repository as token_usage, repository::transcript_scan_repository as transcript_scan};
pub use crate::vulnerability::{repository::scan_scope_repository as scan_scope, repository::security_advisory_repository as security_advisory, repository::vulnerability_exposure_repository as vulnerability_exposure};
pub use crate::workingset::repository::{working_set_place_repository as working_set_place, working_set_task_repository as working_set_task};
pub use crate::wrapup::repository::wrapup_repository as wrapup;
pub use crate::wrapup::repository::wrapup_version_repository as wrapup_version;
pub use crate::query_support::{at_most_one, contains_ignore_case, equals_ignore_case};
pub use crate::stamped_update::update_if_changed;
