//! The schema: `baseline` builds it as release v0.2.x left it, and each later change is a
//! migration of its own, named by its id and applied in order.
//!
//! Types: ids and instants are TEXT (an `Id` and an `Instant` are stored as their text),
//! `VARCHAR(n)` carries a length SQLite does not enforce (the model does, see
//! `crate::constraints`), booleans are 0/1.

mod baseline;
mod m031_project_section;
mod m032_project_icon_image;
mod m033_project_component;
mod m034_company_logo_image;
mod m035_mermaid_diagram;
mod m036_token_usage;
mod m037_skill_placement;
mod m038_skill_assignment;
mod m039_step_flow;
mod m040_flow_start_end;
mod m041_token_usage_day;
mod m042_step_max_visits;
mod m043_diagram_walkthrough;
mod m044_connection;
mod m045_connection_proxy;
mod m046_drop_task_revision;
mod m047_vulnerability;
mod m048_exposure_conclusion;
mod m049_deployment_graph;
mod m050_graph_step_place;
mod m051_binding_label;
mod m052_advisory_reach;
mod m053_visit_report;
mod m054_release_on_run;
mod m055_epic;
mod m056_step_session;
mod m057_telemetry_setting;
mod m058_run_queue_session_kind;
mod m059_shared_connection;
mod m060_step_snapshot;
mod m061_check;
mod m062_wrapup_version;
mod m063_quick_task;
mod m064_task_dependency;
mod m065_parallel_sessions;
mod m066_task_worktree;
mod m067_task_deviation;
mod m068_drop_orphan_note_links;
mod m069_task_feedback;
mod m070_drop_review_note;
mod m071_feedback_passes;
mod m072_connection_self_signed;
mod m073_revision_target;
mod m074_accept_done_tasks;
mod m075_task_manager;
mod m076_commit_reference_step_kept;
mod m077_foreign_key_indexes;
mod m078_enum_and_scope_checks;
mod m079_step_owned_task_keys;
mod m080_task_tracker_link;
mod m081_pull_request_flow;
mod m082_task_pull_request;
mod m083_pull_request_merged;
mod m084_note_owned_by_task;
mod m085_task_tracker_synced_content;
mod m086_task_code;
mod m087_commit_reference_component;
mod m088_skill_arguments;
mod m089_confluence_connection;
mod m090_component_summary;
mod m091_task_decision;
mod m092_section_context;
mod m093_working_set;
mod m094_context_fill;
mod m095_project_export;
mod m096_tracker_picture;
mod m097_run_queue_provider;
mod m098_task_branch_delivery;
mod m099_run_queue_claude_options;
mod m100_merge_waits_for_clean_worktree;
mod m101_section_coordinate;
mod m102_knowledge_change;
mod m103_knowledge_version;
mod m104_project_knowledge_proposals;
mod m105_project_review_session_writes;
mod m106_antigravity_provider;
mod m107_knowledge_change_run;
mod m108_step_session_provider;
mod m109_project_auto_approve_steps;
mod m110_task_review_feedback;
mod m111_step_guide_and_developer_profile;
mod m112_diagram_commit_hash;
mod m113_automatic_revision;
mod m114_run_queue_auto_switch_provider;
mod migration_support;
mod migrator;

pub use migrator::Migrator;

pub(crate) use baseline::{adopt as adopt_baseline, check as check_baseline};
pub(crate) use migration_support::{changeset, exec};
