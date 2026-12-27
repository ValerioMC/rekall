use std::path::PathBuf;
use std::sync::Arc;

use crate::{check, claude, commit, component, context, context_fill, decision, deviation, diagram, feedback, flow, inventory, knowledge, note, preview, principle, profile, review, search, section, step, task, timeentry, token, vulnerability, wrapup, Ctx};

/// Every service, built once over one context: what a controller or a tool is handed.
#[derive(Clone)]
pub struct Services {
    pub ctx: Ctx,
    pub steps: step::TaskStepService,
    pub task_authoring: task::TaskAuthoringService,
    pub task_descriptions: task::TaskDescriptionService,
    pub task_principles: task::TaskPrincipleService,
    pub epic_membership: task::EpicMembershipService,
    pub step_bindings: step::StepBindingService,
    pub step_placement: flow::StepPlacementService,
    pub step_links: flow::StepLinkService,
    pub flow: flow::FlowService,
    pub flow_proposals: flow::FlowProposalService,
    pub review: review::TaskReviewService,
    pub wrapups: wrapup::WrapupService,
    pub wrapup_freshness: wrapup::WrapupFreshnessService,
    pub notes: note::NoteService,
    pub deviations: deviation::DeviationService,
    pub decisions: decision::DecisionService,
    pub feedback: feedback::FeedbackService,
    pub diagrams: diagram::DiagramService,
    pub diagram_drift: diagram::DiagramDriftService,
    pub walkthrough_notes: diagram::WalkthroughNoteService,
    pub sections: section::ProjectSectionService,
    pub knowledge_proposals: knowledge::KnowledgeProposalService,
    pub knowledge_page_discussion: knowledge::KnowledgePageDiscussionService,
    pub session_writes: knowledge::SessionKnowledgeWriteService,
    pub knowledge_sources: knowledge::KnowledgeSourceService,
    pub components: component::ProjectComponentService,
    pub developer_profile: profile::DeveloperProfileService,
    pub principles: principle::ProjectPrincipleService,
    pub principle_authoring: principle::PrincipleAuthoringService,
    pub principle_library: principle::PrincipleLibraryService,
    pub preview: preview::PreviewService,
    pub mockup_reviews: preview::MockupReviewService,
    pub time_entries: timeentry::TimeEntryService,
    pub token_usage: token::TokenUsageService,
    pub context_fills: context_fill::ContextFillService,
    pub context: context::ContextService,
    pub renderer: context::ContextRenderer,
    pub session_pictures: context::SessionPictures,
    pub context_size: context::ContextSizeService,
    pub search: search::SearchService,
    pub commit_references: commit::CommitReferenceService,
    pub task_changes: commit::TaskChangesService,
    pub auto_commit: commit::AutoCommitService,
    pub principle_claims: commit::PrincipleClaimService,
    pub step_snapshots: commit::StepSnapshotService,
    pub check_execution: check::CheckExecutionService,
    pub repositories: commit::GitRepositoryInspector,
    pub task_work: claude::TaskWorkService,
    pub terminal_launch: claude::TerminalLaunchService,
    pub inventory: inventory::DependencyInventoryService,
    pub inventory_recording: vulnerability::InventoryRecordingService,
    pub advisories: vulnerability::SecurityAdvisoryService,
    pub exposures: vulnerability::VulnerabilityExposureService,
}

impl Services {
    pub fn new(ctx: Ctx, check_runner: Arc<dyn check::CheckRunner>) -> Self {
        let time_entries = timeentry::TimeEntryService::new(ctx.clone());
        let commit_references = commit::CommitReferenceService::new(ctx.clone());
        let context = context::ContextService::new(ctx.clone());
        let steps = step::TaskStepService::new(ctx.clone(), time_entries.clone());
        let review = review::TaskReviewService::new(ctx.clone(), time_entries.clone(), steps.clone());
        let step_bindings = step::StepBindingService::new(ctx.clone(), steps.clone());
        let step_placement = flow::StepPlacementService::new(ctx.clone(), steps.clone());
        let step_links = flow::StepLinkService::new(ctx.clone(), steps.clone());
        let flow = flow::FlowService::new(ctx.clone(), steps.clone(), step_links.clone(), flow::StepVisitService::new(ctx.clone()));
        let flow_proposals = flow::FlowProposalService::new(ctx.clone(), steps.clone(), step_links.clone(), step_placement.clone());
        let inventory = inventory::DependencyInventoryService::new(ctx.clone());
        let diagrams = diagram::DiagramService::new(ctx.clone(), commit::GitRepositoryInspector);
        let exposures = vulnerability::VulnerabilityExposureService::new(ctx.clone(), commit::GitRepositoryInspector);
        Self {
            task_authoring: task::TaskAuthoringService::new(ctx.clone(), steps.clone(), flow_proposals.clone()),
            task_descriptions: task::TaskDescriptionService::new(ctx.clone()),
            epic_membership: task::EpicMembershipService::new(ctx.clone()),
            task_principles: task::TaskPrincipleService::new(ctx.clone(), step::PrincipleLoadService::new(ctx.clone(), steps.clone())),
            steps,
            step_bindings,
            step_placement,
            step_links,
            flow,
            flow_proposals,
            wrapup_freshness: wrapup::WrapupFreshnessService::new(ctx.clone()),
            wrapups: wrapup::WrapupService::new(ctx.clone(), review.clone(), commit::GitRepositoryInspector),
            notes: note::NoteService::new(ctx.clone()),
            deviations: deviation::DeviationService::new(ctx.clone()),
            decisions: decision::DecisionService::new(ctx.clone()),
            feedback: feedback::FeedbackService::new(ctx.clone()),
            diagram_drift: diagram::DiagramDriftService::new(ctx.clone(), diagrams.clone(), commit::GitRepositoryInspector),
            diagrams,
            walkthrough_notes: diagram::WalkthroughNoteService::new(ctx.clone()),
            sections: section::ProjectSectionService::new(ctx.clone()),
            knowledge_proposals: knowledge::KnowledgeProposalService::new(ctx.clone()),
            knowledge_page_discussion: knowledge::KnowledgePageDiscussionService::new(ctx.clone()),
            session_writes: knowledge::SessionKnowledgeWriteService::new(ctx.clone()),
            knowledge_sources: knowledge::KnowledgeSourceService::new(ctx.clone()),
            components: component::ProjectComponentService::new(ctx.clone()),
            developer_profile: profile::DeveloperProfileService::new(ctx.clone()),
            principles: principle::ProjectPrincipleService::new(ctx.clone()),
            principle_authoring: principle::PrincipleAuthoringService::new(ctx.clone()),
            principle_library: principle::PrincipleLibraryService::new(ctx.clone(), principle::ProjectPrincipleService::new(ctx.clone())),
            preview: preview::PreviewService::new(ctx.clone(), Arc::new(preview::UnavailablePreviewHost)),
            mockup_reviews: preview::MockupReviewService::new(ctx.clone()),
            renderer: context::ContextRenderer,
            session_pictures: context::SessionPictures::default(),
            context_size: context::ContextSizeService::new(ctx.clone(), context.clone(), context::SessionPictures::default()),
            search: search::SearchService::new(ctx.clone()),
            task_changes: commit::TaskChangesService::new(ctx.clone()),
            auto_commit: commit::AutoCommitService::new(ctx.clone(), commit_references.clone()),
            principle_claims: commit::PrincipleClaimService::new(ctx.clone(), commit::AutoCommitService::new(ctx.clone(), commit_references.clone())),
            step_snapshots: commit::StepSnapshotService::new(ctx.clone()),
            check_execution: check::CheckExecutionService::new(ctx.clone(), check_runner),
            repositories: commit::GitRepositoryInspector,
            task_work: claude::TaskWorkService::new(ctx.clone()),
            terminal_launch: claude::TerminalLaunchService::new(ctx.clone()),
            token_usage: token::TokenUsageService::new(ctx.clone()),
            context_fills: context_fill::ContextFillService::new(ctx.clone()),
            inventory_recording: vulnerability::InventoryRecordingService::new(ctx.clone(), inventory.clone(), exposures.clone()),
            advisories: vulnerability::SecurityAdvisoryService::new(ctx.clone()),
            inventory,
            exposures,
            context,
            commit_references,
            review,
            time_entries,
            ctx,
        }
    }

    /// The texts a session reads then say where their pictures are.
    pub fn with_pictures_folder(mut self, folder: Option<PathBuf>) -> Self {
        self.session_pictures = context::SessionPictures::new(folder);
        self.context_size = context::ContextSizeService::new(self.ctx.clone(), self.context.clone(), self.session_pictures.clone());
        self
    }

    /// Connects the mockup host shared by MCP and HTTP.
    pub fn with_preview_host(mut self, host: Arc<dyn preview::PreviewHost>) -> Self {
        self.preview = preview::PreviewService::new(self.ctx.clone(), host);
        self
    }
}
