//! The persistence layer, one folder per domain: each table's SeaORM entity with the state rules
//! that live on it (`task_step::Model::mark_state`, `task::Model::mark_review_state`, the run queue's
//! moves) and its limits as a `validate`, and beside it the query functions over that table. The
//! entities are re-exported here by table name and the queries in `repository` by the same name.
//!
//! `updated_at` moves only when a value does: `Stamped` marks the rows that follow that rule, and
//! `repository::update_if_changed` is the write that applies it. The schema starts from a baseline
//! (the state release v0.2.x left), with each later change a migration on top; a v0.2.x file is
//! moved onto the baseline when it is opened.

pub mod constraints;
#[macro_use]
pub mod enums;
pub mod migration;
pub mod repository;
pub mod slug;
pub mod stamped;
pub mod task_key;

mod database;
mod query_support;
mod stamped_update;

pub mod catalog;
pub mod check;
pub mod commit;
pub mod component;
pub mod connection;
pub mod context_fill;
pub mod decision;
pub mod dependency;
pub mod deviation;
pub mod diagram;
pub mod export;
pub mod feedback;
pub mod flow;
pub mod graph;
pub mod inventory;
pub mod knowledge;
pub mod note;
pub mod picture;
pub mod preview;
pub mod principle;
pub mod profile;
pub mod queue;
pub mod section;
pub mod skill;
pub mod step;
pub mod tag;
pub mod task;
pub mod telemetry;
pub mod tracker;
pub mod timeentry;
pub mod token;
pub mod vulnerability;
pub mod workingset;
pub mod wrapup;

pub use catalog::{entity::company, entity::company_logo_image, entity::project, entity::project_icon_image};
pub use check::{entity::done_check, entity::done_check_result};
pub use commit::{entity::commit_reference, entity::step_snapshot, entity::step_snapshot_file};
pub use component::entity::project_component;
pub use connection::{entity::connection_access, entity::connection_company, entity::external_connection, entity::project_connection};
pub use diagram::entity::walkthrough_note;
pub use decision::{entity::task_decision, entity::task_decision_detail, entity::task_decision_line, entity::task_decision_option};
pub use decision::enums::{DecisionSource, DecisionState, Speaker};
pub use decision::DecisionRecord;
pub use dependency::entity::task_dependency;
pub use deviation::entity::task_deviation;
pub use export::entity::{project_export, project_export_file};
pub use feedback::entity::task_feedback;
pub use flow::{entity::step_link, entity::step_visit};
pub use graph::{entity::deployment_graph, entity::graph_route, entity::graph_step};
pub use inventory::entity::project_dependency;
pub use knowledge::entity::{knowledge_change, knowledge_coverage, knowledge_version};
pub use knowledge::enums::{KnowledgeAction, KnowledgeChangeState, KnowledgeChangeStatus, KnowledgeSubject};
pub use knowledge::{
    BlueprintSnapshot, ComponentSnapshot, CoordinateSnapshot, EntryVersion, KnowledgeSnapshot, PageSnapshot, PageVersion, SourceTasks, VersionSnapshot,
};
pub use note::entity::document;
pub use picture::repository::picture_text_repository::TextTable;
pub use preview::entity::mockup_review;
pub use principle::entity::{principle_set, principle_topic, project_principle, project_principle_exclusion, project_principle_set, task_principle_set};
pub use profile::entity::developer_profile;
pub use queue::{entity::run_queue, entity::run_queue_item};
pub use section::entity::{project_section, section_context, section_coordinate};
pub use skill::{entity::skill_arguments, entity::skill_name, entity::skill_placement, entity::tag_skill, entity::task_skill};
pub use step::{entity::step_pass, entity::task_step};
pub use telemetry::entity::telemetry_setting;
pub use workingset::entity::{working_set_place, working_set_task};
pub use tracker::entity::{task_pull_request, task_tracker_link, tracker_picture};
pub use timeentry::entity::time_entry;
pub use token::{entity::token_usage, entity::transcript_scan};
pub use vulnerability::{entity::scan_scope, entity::security_advisory, entity::vulnerability_exposure};
pub use enums::*;
pub use slug::Slug;
pub use task_key::TaskKey;
pub use stamped::Stamped;
pub use database::{check_openable, open, open_in_memory, open_temporary, Database, DATA_FILE_NAME};

pub mod prelude {
    pub use super::commit_reference::{Entity as CommitReference, Model as CommitReferenceModel};
    pub use super::company::{Entity as Company, Model as CompanyModel};
    pub use super::connection_access::{Entity as ConnectionAccess, Model as ConnectionAccessModel};
    pub use super::context_fill::{Entity as ContextFill, Model as ContextFillModel};
    pub use super::connection_company::{Entity as ConnectionCompany, Model as ConnectionCompanyModel};
    pub use super::company_logo_image::{Entity as CompanyLogoImage, Model as CompanyLogoImageModel};
    pub use super::done_check::{Entity as DoneCheck, Model as DoneCheckModel};
    pub use super::done_check_result::{Entity as DoneCheckResult, Model as DoneCheckResultModel};
    pub use super::developer_profile::{Entity as DeveloperProfile, Model as DeveloperProfileModel};
    pub use super::deployment_graph::{Entity as DeploymentGraph, Model as DeploymentGraphModel};
    pub use super::diagram::{Entity as Diagram, Model as DiagramModel};
    pub use super::walkthrough_note::{Entity as WalkthroughNote, Model as WalkthroughNoteModel};
    pub use super::document::{Entity as Document, Model as DocumentModel};
    pub use super::external_connection::{Entity as ExternalConnection, Model as ExternalConnectionModel};
    pub use super::graph_route::{Entity as GraphRoute, Model as GraphRouteModel};
    pub use super::graph_step::{Entity as GraphStep, Model as GraphStepModel};
    pub use super::knowledge_change::{Entity as KnowledgeChange, Model as KnowledgeChangeModel};
    pub use super::knowledge_coverage::{Entity as KnowledgeCoverage, Model as KnowledgeCoverageModel};
    pub use super::knowledge_version::{Entity as KnowledgeVersion, Model as KnowledgeVersionModel};
    pub use super::mockup_review::{Entity as MockupReview, Model as MockupReviewModel};
    pub use super::principle::{Entity as Principle, Model as PrincipleModel};
    pub use super::principle_set::{Entity as PrincipleSet, Model as PrincipleSetModel};
    pub use super::principle_topic::{Entity as PrincipleTopic, Model as PrincipleTopicModel};
    pub use super::project_principle::{Entity as ProjectPrinciple, Model as ProjectPrincipleModel};
    pub use super::project_principle_exclusion::{Entity as ProjectPrincipleExclusion, Model as ProjectPrincipleExclusionModel};
    pub use super::project_principle_set::{Entity as ProjectPrincipleSet, Model as ProjectPrincipleSetModel};
    pub use super::task_principle_set::{Entity as TaskPrincipleSet, Model as TaskPrincipleSetModel};
    pub use super::project::{Entity as Project, Model as ProjectModel};
    pub use super::project_component::{Entity as ProjectComponent, Model as ProjectComponentModel};
    pub use super::project_dependency::{Entity as ProjectDependency, Model as ProjectDependencyModel};
    pub use super::project_export::{Entity as ProjectExport, Model as ProjectExportModel};
    pub use super::project_export_file::{Entity as ProjectExportFile, Model as ProjectExportFileModel};
    pub use super::project_connection::{Entity as ProjectConnection, Model as ProjectConnectionModel};
    pub use super::project_icon_image::{Entity as ProjectIconImage, Model as ProjectIconImageModel};
    pub use super::project_section::{Entity as ProjectSection, Model as ProjectSectionModel};
    pub use super::section_context::{Entity as SectionContext, Model as SectionContextModel};
    pub use super::section_coordinate::{Entity as SectionCoordinate, Model as SectionCoordinateModel};
    pub use super::run_queue::{Entity as RunQueue, Model as RunQueueModel};
    pub use super::run_queue_item::{Entity as RunQueueItem, Model as RunQueueItemModel};
    pub use super::security_advisory::{Entity as SecurityAdvisory, Model as SecurityAdvisoryModel};
    pub use super::skill_placement::{Entity as SkillPlacement, Model as SkillPlacementModel};
    pub use super::step_link::{Entity as StepLink, Model as StepLinkModel};
    pub use super::step_visit::{Entity as StepVisit, Model as StepVisitModel};
    pub use super::tag::{Entity as Tag, Model as TagModel};
    pub use super::tag_skill::{Entity as TagSkill, Model as TagSkillModel};
    pub use super::task::{Entity as Task, Model as TaskModel};
    pub use super::task_decision::{Entity as TaskDecision, Model as TaskDecisionModel};
    pub use super::task_decision_detail::{Entity as TaskDecisionDetail, Model as TaskDecisionDetailModel};
    pub use super::task_decision_line::{Entity as TaskDecisionLine, Model as TaskDecisionLineModel};
    pub use super::task_decision_option::{Entity as TaskDecisionOption, Model as TaskDecisionOptionModel};
    pub use super::task_dependency::{Entity as TaskDependency, Model as TaskDependencyModel};
    pub use super::{DecisionSource, DecisionState, Speaker};
    pub use super::{KnowledgeAction, KnowledgeChangeState, KnowledgeSubject};
    pub use super::task_deviation::{Entity as TaskDeviation, Model as TaskDeviationModel};
    pub use super::task_feedback::{Entity as TaskFeedback, Model as TaskFeedbackModel};
    pub use super::task_skill::{Entity as TaskSkill, Model as TaskSkillModel};
    pub use super::task_step::{Entity as TaskStep, Model as TaskStepModel};
    pub use super::time_entry::{Entity as TimeEntry, Model as TimeEntryModel};
    pub use super::token_usage::{Entity as TokenUsage, Model as TokenUsageModel};
    pub use super::transcript_scan::{Entity as TranscriptScan, Model as TranscriptScanModel};
    pub use super::vulnerability_exposure::{Entity as VulnerabilityExposure, Model as VulnerabilityExposureModel};
    pub use super::working_set_place::{Entity as WorkingSetPlace, Model as WorkingSetPlaceModel};
    pub use super::working_set_task::{Entity as WorkingSetTask, Model as WorkingSetTaskModel};
    pub use super::wrapup::{Entity as Wrapup, Model as WrapupModel};
    pub use super::enums::*;
}
