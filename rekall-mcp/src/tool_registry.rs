use std::sync::Arc;

use rekall_core::Services;

use crate::protocol::McpTool;

use crate::commit::CommitReferenceTool;
use crate::component::{ComponentReadTool, ComponentTool};
use crate::context::ContextTool;
use crate::decision::DecisionTool;
use crate::deviation::DeviationTool;
use crate::diagram::{DiagramTool, WalkthroughAnswerTool};
use crate::feedback::FeedbackTool;
use crate::flow::{FlowProposalTool, ReplanTool};
use crate::inventory::InventoryTool;
use crate::knowledge::{ProposeKnowledgeTool, ProposePageDiscussionTool, ReadKnowledgeTool, ReadPageDiscussionTool};
use crate::note::NoteTool;
use crate::preview::PreviewTool;
use crate::principle::{PrincipleLoadTool, PrincipleReadTool, PrincipleWriteTool};
use crate::search::SearchTool;
use crate::section::{ProjectSectionTool, SectionReadTool};
use crate::step::{StepDeletionTool, StepEditTool, StepProposalTool, StepReadTool, StepStateTool};
use crate::task::{EpicMembershipTool, TaskCreationTool, TaskDescriptionTool};
use crate::vulnerability::{AssessmentTool, VulnerabilityReadTool};
use crate::wrapup::WrapupTool;

/// Every tool, in the order `tools/list` announces them.
pub fn all(services: &Services) -> Vec<Arc<dyn McpTool>> {
    vec![
        Arc::new(CommitReferenceTool::new(services.commit_references.clone())),
        Arc::new(ContextTool::new(services.context.clone(), services.session_pictures.clone())),
        Arc::new(TaskCreationTool::new(services.task_authoring.clone())),
        Arc::new(EpicMembershipTool::new(services.epic_membership.clone())),
        Arc::new(TaskDescriptionTool::new(services.task_descriptions.clone())),
        Arc::new(NoteTool::new(services.notes.clone())),
        Arc::new(PreviewTool::new(services.preview.clone())),
        Arc::new(DeviationTool::new(services.deviations.clone())),
        Arc::new(DecisionTool::new(services.decisions.clone())),
        Arc::new(FeedbackTool::new(services.feedback.clone())),
        Arc::new(StepProposalTool::new(services.steps.clone())),
        Arc::new(FlowProposalTool::new(services.flow_proposals.clone())),
        Arc::new(ReplanTool::new(services.flow_proposals.clone())),
        Arc::new(StepDeletionTool::new(services.steps.clone())),
        Arc::new(StepReadTool::new(services.steps.clone(), services.session_pictures.clone())),
        Arc::new(StepEditTool::new(services.steps.clone())),
        Arc::new(StepStateTool::new(services.principle_claims.clone(), services.check_execution.clone(), services.auto_commit.clone(), services.step_snapshots.clone(), services.steps.clone(), services.flow.clone())),
        Arc::new(WrapupTool::new(services.principle_claims.clone(), services.check_execution.clone(), services.auto_commit.clone(), services.wrapups.clone())),
        Arc::new(DiagramTool::new(services.diagrams.clone())),
        Arc::new(WalkthroughAnswerTool::new(services.walkthrough_notes.clone())),
        Arc::new(ProjectSectionTool::new(services.session_writes.clone())),
        Arc::new(SectionReadTool::new(services.sections.clone(), services.session_pictures.clone())),
        Arc::new(ReadKnowledgeTool::new(services.knowledge_sources.clone(), services.session_pictures.clone())),
        Arc::new(ProposeKnowledgeTool::new(services.knowledge_proposals.clone())),
        Arc::new(ReadPageDiscussionTool::new(services.knowledge_page_discussion.clone())),
        Arc::new(ProposePageDiscussionTool::new(services.knowledge_page_discussion.clone())),
        Arc::new(ComponentTool::new(services.session_writes.clone())),
        Arc::new(ComponentReadTool::new(services.components.clone(), services.session_pictures.clone())),
        Arc::new(PrincipleWriteTool::new(services.principle_authoring.clone())),
        Arc::new(PrincipleReadTool::new(services.principle_library.clone())),
        Arc::new(PrincipleLoadTool::new(services.task_principles.clone())),
        Arc::new(SearchTool::new(services.search.clone())),
        Arc::new(InventoryTool::new(services.inventory_recording.clone())),
        Arc::new(VulnerabilityReadTool::new(services.exposures.clone())),
        Arc::new(AssessmentTool::new(services.exposures.clone())),
    ]
}
