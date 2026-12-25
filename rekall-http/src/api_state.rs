use std::path::PathBuf;
use std::sync::Arc;

use rekall_core::commit::{CommitReferenceService, TaskChangesService};
use rekall_core::connection::ConnectionCheckService;
use rekall_core::context::ContextSizeService;
use rekall_core::context_fill::ContextFillService;
use rekall_core::diagram::{DiagramDriftService, DiagramService, WalkthroughNoteService};
use rekall_core::flow::{FlowService, StepLinkService, StepPlacementService};
use rekall_core::inventory::DependencyInventoryService;
use rekall_core::search::SearchService;
use rekall_core::section::ProjectSectionService;
use rekall_core::step::{StepBindingService, TaskStepService};
use rekall_core::profile::DeveloperProfileService;
use rekall_core::telemetry::TelemetrySettingsService;
use rekall_core::timeentry::TimeEntryService;
use rekall_core::version::RUNNING_VERSION;
use rekall_core::token::TokenUsageService;
use rekall_core::vulnerability::{ScanSettingsService, SecurityAdvisoryService, VulnerabilityExposureService, VulnerabilityScanService};
use rekall_core::wrapup::{WrapupFreshnessService, WrapupService};
use rekall_core::queue::RunQueueService;
use rekall_core::skill::SkillGroupService;
use rekall_core::Services;

use rekall_console::{adherence, backup, catalog, chat, check, claude, component, connection, decision, dependency, deviation, diagram, export, feedback, filesystem, graph, guard, knowledge, note, picture, preview, principle, queue, quick, section, settings, skill, tag, terminal, version, vulnerability, workingset, worktree};

use crate::{ApiPorts, StepEventStream};

/// What the handlers share: each service a controller calls, and nothing it does not.
#[derive(Clone)]
pub struct ApiState {
    pub steps: TaskStepService,
    pub step_bindings: StepBindingService,
    pub step_placement: StepPlacementService,
    pub step_links: StepLinkService,
    pub flow: FlowService,
    pub wrapups: WrapupService,
    pub wrapup_freshness: WrapupFreshnessService,
    pub time_entries: TimeEntryService,
    pub token_usage: TokenUsageService,
    pub commit_references: CommitReferenceService,
    pub task_changes: TaskChangesService,
    pub context_size: ContextSizeService,
    pub context_fills: ContextFillService,
    pub search: SearchService,
    pub diagrams: DiagramService,
    pub diagram_drift: DiagramDriftService,
    pub walkthrough_notes: WalkthroughNoteService,
    pub sections: ProjectSectionService,
    pub inventory: DependencyInventoryService,
    pub advisories: SecurityAdvisoryService,
    pub exposures: VulnerabilityExposureService,
    pub scans: VulnerabilityScanService,
    pub scan_settings: ScanSettingsService,
    pub telemetry: TelemetrySettingsService,
    pub developer_profile: DeveloperProfileService,
    pub principle_sets: principle::PrincipleSetService,
    pub principle_topics: principle::PrincipleTopicService,
    pub principles: principle::PrincipleService,
    pub principle_adoption: principle::PrincipleAdoptionService,
    pub principle_export: principle::PrincipleExportService,
    pub principle_import: principle::PrincipleImportService,
    pub vulnerability_fixes: vulnerability::VulnerabilityFixService,
    pub companies: catalog::CompanyService,
    pub logos: catalog::CompanyLogoService,
    pub projects: catalog::ProjectService,
    pub tasks: catalog::TaskService,
    pub epic_conversions: catalog::TaskEpicConversionService,
    pub documents: note::DocumentService,
    pub tags: tag::TagService,
    pub skill_assignments: skill::SkillAssignmentService,
    pub diagram_catalog: diagram::DiagramCatalogService,
    pub sources: diagram::SourceExcerptService,
    pub walkthrough_note_catalog: diagram::WalkthroughNoteCatalogService,
    pub section_catalog: section::ProjectSectionCatalogService,
    pub coordinates: section::CoordinateService,
    pub knowledge_changes: knowledge::KnowledgeChangeService,
    pub knowledge_coverage: knowledge::KnowledgeCoverageService,
    pub knowledge_decisions: knowledge::KnowledgeDecisionService,
    pub knowledge_trials: knowledge::KnowledgeTrialService,
    pub knowledge_versions: knowledge::KnowledgeVersionService,
    pub section_contexts: section::SectionContextService,
    pub section_layout: section::SectionLayoutService,
    pub component_catalog: component::ProjectComponentCatalogService,
    pub exports: export::ProjectExportService,
    pub checks: check::CheckService,
    pub task_dependencies: dependency::TaskDependencyService,
    pub task_decisions: decision::TaskDecisionService,
    pub working_set: workingset::WorkingSetService,
    pub task_deviations: deviation::TaskDeviationService,
    pub feedback: feedback::FeedbackService,
    pub task_branches: worktree::TaskBranchService,
    pub adherence: adherence::PlanAdherenceService,
    pub graphs: graph::DeploymentGraphService,
    pub guard_context: guard::GuardContextService,
    pub graph_attach: graph::GraphAttachService,
    pub connections: connection::ConnectionService,
    pub connection_credentials: connection::ConnectionCredentialService,
    pub connection_credential_reveals: connection::ConnectionCredentialRevealService,
    pub kubeconfig_preview: connection::KubeconfigPreviewService,
    pub project_connections: connection::ProjectConnectionService,
    pub repository_discovery: connection::RepositoryDiscoveryService,
    pub connection_access: connection::ConnectionAccessQueryService,
    pub jira_issues: connection::JiraIssueService,
    pub confluence_spaces: connection::ConfluenceSpaceService,
    pub connection_targets: connection::ConnectionTargetService,
    pub gitlab_targets: connection::GitlabTargetService,
    pub task_tracker_sync: connection::TaskTrackerSyncService,
    pub icons: catalog::ProjectIconService,
    pub directories: filesystem::DirectoryListingService,
    pub chat: chat::ChatService,
    pub terminals: terminal::TerminalService,
    pub quick_tasks: quick::QuickTaskService,
    pub terminal_pipe: terminal::TerminalPipeService,
    pub run_queue: queue::RunQueueControlService,
    pub usage_meter: claude::UsageMeterService,
    pub codex: rekall_console::codex::CodexService,
    pub antigravity: rekall_console::antigravity::AntigravityService,
    pub claude_folder: claude::ClaudeFolderService,
    pub claude_install: claude::ClaudeInstallService,
    pub claude_models: claude::ClaudeModelService,
    pub claude_command_update: claude::ClaudeCommandUpdateService,
    pub guard_protection: rekall_console::guard::GuardProtectionService,
    pub skill_groups: SkillGroupService,
    pub credential_hand_out: connection::CredentialHandOutService,
    pub connection_checks: ConnectionCheckService,
    pub backups: backup::BackupService,
    pub database_folders: settings::DatabaseFolderService,
    pub pictures: picture::PictureService,
    pub picture_cleanup: picture::PictureCleanupService,
    pub previews: preview::PreviewConsoleService,
    pub update_check: version::UpdateCheckService,
    pub stream: Arc<StepEventStream>,
}

/// The services the API builds from other services, before the state is assembled.
struct Wired {
    tasks: catalog::TaskService,
    project_connections: connection::ProjectConnectionService,
    projects: catalog::ProjectService,
    connections: connection::ConnectionService,
    component_catalog: component::ProjectComponentCatalogService,
    repository_discovery: connection::RepositoryDiscoveryService,
    jira_issues: connection::JiraIssueService,
    confluence_spaces: connection::ConfluenceSpaceService,
    connection_targets: connection::ConnectionTargetService,
    gitlab_targets: connection::GitlabTargetService,
    task_tracker_sync: connection::TaskTrackerSyncService,
    vulnerability_fixes: vulnerability::VulnerabilityFixService,
    graphs: graph::DeploymentGraphService,
    graph_attach: graph::GraphAttachService,
    terminals: terminal::TerminalService,
    quick_tasks: quick::QuickTaskService,
}

impl Wired {
    fn of(ctx: &rekall_core::Ctx, services: &Services, ports: &ApiPorts) -> Self {
        let tasks = catalog::TaskService::new(ctx.clone(), services.review.clone(), services.time_entries.clone());
        let project_connections = connection::ProjectConnectionService::new(ctx.clone());
        let projects = catalog::ProjectService::new(ctx.clone(), services.repositories, rekall_core::worktree::PullRequestFlowService);
        let connections = connection::ConnectionService::new(ctx.clone(), ports.secrets.clone());
        let component_catalog = component::ProjectComponentCatalogService::new(ctx.clone());
        let repository_discovery = connection::RepositoryDiscoveryService::new(
            ctx.clone(),
            services.repositories,
            projects.clone(),
            connections.clone(),
            project_connections.clone(),
            component_catalog.clone(),
        );
        let jira_issues = connection::JiraIssueService::new(ctx.clone(), project_connections.clone(), tasks.clone(), ports.secrets.clone(), ports.jira.clone());
        let section_catalog = section::ProjectSectionCatalogService::new(ctx.clone());
        let confluence_spaces = connection::ConfluenceSpaceService::new(
            ctx.clone(),
            project_connections.clone(),
            projects.clone(),
            section_catalog,
            ports.secrets.clone(),
            ports.confluence.clone(),
        );
        let gitlab_targets = connection::GitlabTargetService::new(ctx.clone(), ports.secrets.clone(), ports.gitlab.clone());
        let connection_targets = connection::ConnectionTargetService::new(ctx.clone(), project_connections.clone(), ports.secrets.clone(), ports.jira.clone(), ports.confluence.clone(), gitlab_targets.clone());
        let task_tracker_sync = connection::TaskTrackerSyncService::new(ports.task_tracker.clone(), tasks.clone());
        let vulnerability_fixes = vulnerability::VulnerabilityFixService::new(ctx.clone(), services.exposures.clone(), tasks.clone(), services.steps.clone());
        let graphs = graph::DeploymentGraphService::new(ctx.clone());
        let graph_attach = graph::GraphAttachService::new(
            ctx.clone(),
            graphs.clone(),
            tasks.clone(),
            services.steps.clone(),
            services.step_links.clone(),
            services.step_placement.clone(),
            services.step_bindings.clone(),
        );
        let terminals = terminal::TerminalService::new(ports.terminals.clone(), ports.task_worktrees.clone(), services.knowledge_page_discussion.clone());
        let quick_tasks = quick::QuickTaskService::new(ctx.clone(), tasks.clone(), terminals.clone());
        Self { tasks, project_connections, projects, connections, component_catalog, repository_discovery, jira_issues, confluence_spaces, connection_targets, gitlab_targets, task_tracker_sync, vulnerability_fixes, graphs, graph_attach, terminals, quick_tasks }
    }
}

impl ApiState {
    /// The composition root of the API: `services` is taken apart here, so each controller
    /// reaches only the services it calls. `user_home` is where the path picker starts; `scans`
    /// is built by the caller, which also runs it on a schedule, over the same `scan_settings`.
    pub fn new(
        services: Services,
        stream: Arc<StepEventStream>,
        user_home: PathBuf,
        scans: VulnerabilityScanService,
        scan_settings: ScanSettingsService,
        ports: ApiPorts,
    ) -> Self {
        let ctx = services.ctx.clone();
        let Wired { tasks, project_connections, projects, connections, component_catalog, repository_discovery, jira_issues, confluence_spaces, connection_targets, gitlab_targets, task_tracker_sync, vulnerability_fixes, graphs, graph_attach, terminals, quick_tasks } =
            Wired::of(&ctx, &services, &ports);
        let knowledge_changes = knowledge::KnowledgeChangeService::new(ctx.clone());
        let knowledge_writers = knowledge::KnowledgeWriters {
            pages: section::ProjectSectionCatalogService::new(ctx.clone()),
            contexts: section::SectionContextService::new(ctx.clone()),
            coordinates: section::CoordinateService::new(ctx.clone()),
            components: component_catalog.clone(),
            projects: projects.clone(),
        };
        let epic_conversions = catalog::TaskEpicConversionService::new(ctx.clone(), tasks.clone(), services.time_entries.clone());
        let picture_cleanup = picture::PictureCleanupService::new(ctx.clone(), ports.pictures.clone());
        let pictures = picture::PictureService::new(ctx.clone(), ports.pictures);
        Self {
            companies: catalog::CompanyService::new(ctx.clone()),
            logos: catalog::CompanyLogoService::new(ctx.clone()),
            projects,
            tasks,
            epic_conversions,
            documents: note::DocumentService::new(ctx.clone()),
            tags: tag::TagService::new(ctx.clone()),
            skill_assignments: skill::SkillAssignmentService::new(ctx.clone()),
            diagram_catalog: diagram::DiagramCatalogService::new(ctx.clone()),
            sources: diagram::SourceExcerptService::new(ctx.clone()),
            walkthrough_note_catalog: diagram::WalkthroughNoteCatalogService::new(ctx.clone()),
            section_catalog: section::ProjectSectionCatalogService::new(ctx.clone()),
            coordinates: section::CoordinateService::new(ctx.clone()),
            knowledge_decisions: knowledge::KnowledgeDecisionService::new(ctx.clone(), knowledge_changes.clone(), knowledge_writers.clone()),
            knowledge_trials: knowledge::KnowledgeTrialService::new(ctx.clone(), knowledge_changes.clone(), knowledge_writers.clone()),
            knowledge_versions: knowledge::KnowledgeVersionService::new(ctx.clone(), knowledge_writers),
            knowledge_changes,
            knowledge_coverage: knowledge::KnowledgeCoverageService::new(ctx.clone()),
            section_contexts: section::SectionContextService::new(ctx.clone()),
            section_layout: section::SectionLayoutService::new(ctx.clone()),
            component_catalog,
            exports: export::ProjectExportService::new(ctx.clone(), pictures.clone()),
            checks: check::CheckService::new(ctx.clone()),
            task_dependencies: dependency::TaskDependencyService::new(ctx.clone(), RunQueueService::new(ctx.clone())),
            task_decisions: decision::TaskDecisionService::new(ctx.clone()),
            working_set: workingset::WorkingSetService::new(ctx.clone()),
            task_deviations: deviation::TaskDeviationService::new(ctx.clone()),
            feedback: feedback::FeedbackService::new(ctx.clone()),
            task_branches: worktree::TaskBranchService::new(ports.task_worktrees.clone()),
            adherence: adherence::PlanAdherenceService::new(ctx.clone()),
            graphs,
            guard_context: guard::GuardContextService::new(ctx.clone(), ports.protected_credential_references.clone(), ports.task_worktrees.clone()),
            graph_attach,
            connections,
            connection_credentials: connection::ConnectionCredentialService::new(ctx.clone(), ports.secrets.clone()),
            connection_credential_reveals: connection::ConnectionCredentialRevealService::new(ctx.clone(), ports.secrets.clone()),
            kubeconfig_preview: connection::KubeconfigPreviewService::new(),
            project_connections,
            repository_discovery,
            connection_access: connection::ConnectionAccessQueryService::new(ctx.clone()),
            jira_issues,
            confluence_spaces,
            connection_targets,
            gitlab_targets,
            task_tracker_sync,
            icons: catalog::ProjectIconService::new(ctx.clone()),
            directories: filesystem::DirectoryListingService::new(user_home),
            steps: services.steps,
            step_bindings: services.step_bindings,
            step_placement: services.step_placement,
            step_links: services.step_links,
            flow: services.flow,
            wrapups: services.wrapups,
            wrapup_freshness: services.wrapup_freshness,
            time_entries: services.time_entries,
            token_usage: services.token_usage,
            commit_references: services.commit_references,
            task_changes: services.task_changes,
            context_size: services.context_size,
            context_fills: services.context_fills,
            search: services.search,
            diagrams: services.diagrams,
            diagram_drift: services.diagram_drift,
            walkthrough_notes: services.walkthrough_notes,
            sections: services.sections,
            inventory: services.inventory,
            advisories: services.advisories,
            exposures: services.exposures,
            scans,
            scan_settings,
            telemetry: TelemetrySettingsService::new(ctx.clone(), ports.secrets.clone()),
            developer_profile: services.developer_profile,
            principle_sets: principle::PrincipleSetService::new(ctx.clone()),
            principle_topics: principle::PrincipleTopicService::new(ctx.clone()),
            principles: principle::PrincipleService::new(ctx.clone()),
            principle_adoption: principle::PrincipleAdoptionService::new(ctx.clone(), services.principles.clone()),
            principle_export: principle::PrincipleExportService::new(ctx.clone()),
            principle_import: principle::PrincipleImportService::new(ctx.clone(), services.principles),
            vulnerability_fixes,
            chat: chat::ChatService::new(ports.terminals.clone(), ports.chat_pipe),
            terminals,
            quick_tasks,
            terminal_pipe: terminal::TerminalPipeService::new(ports.terminal_pipe),
            run_queue: queue::RunQueueControlService::new(RunQueueService::new(ctx.clone()), ports.queue_runner, ports.terminals),
            usage_meter: claude::UsageMeterService::new(ports.usage),
            codex: rekall_console::codex::CodexService::new(ports.codex),
            antigravity: rekall_console::antigravity::AntigravityService::new(ports.antigravity),
            claude_folder: claude::ClaudeFolderService::new(ports.claude_folder),
            claude_command_update: claude::ClaudeCommandUpdateService::new(ports.claude_setup.clone()),
            claude_install: claude::ClaudeInstallService::new(ports.claude_setup),
            claude_models: claude::ClaudeModelService::new(ports.claude_models),
            guard_protection: rekall_console::guard::GuardProtectionService::new(ports.claude_guard, ports.codex_guard, ports.antigravity_guard),
            connection_checks: ConnectionCheckService::new(ctx.clone(), ports.secrets, ports.connection_probe),
            skill_groups: SkillGroupService::new(ctx.clone()),
            credential_hand_out: connection::CredentialHandOutService::new(ports.credential_desk),
            backups: backup::BackupService::new(ports.backups, ports.restore),
            database_folders: settings::DatabaseFolderService::new(ports.database_folders, ports.restart),
            pictures,
            picture_cleanup,
            previews: preview::PreviewConsoleService::new(services.preview),
            update_check: version::UpdateCheckService::new(RUNNING_VERSION, ports.release_feed),
            stream,
        }
    }
}
