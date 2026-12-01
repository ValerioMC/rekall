//! Project `vega` with the page *Setup* and its entry, the component `api`, a blueprint and the
//! task `VG-12`, and the services that propose, decide and restore its knowledge.

use rekall_core::commit::GitRepositoryInspector;
use rekall_core::knowledge::{
    BlueprintEdit, ComponentEdit, CoordinateEdit, KnowledgeAction, KnowledgeProposal, KnowledgeProposalService, PageEdit, ProposedChange,
    ProposedEdit,
};
use rekall_core::worktree::PullRequestFlowService;
use rekall_core::ProjectRef;
use rekall_core::{Ctx, EventBus};
use rekall_kernel::{Id, Instant};
use rekall_store::repository as repo;
use rekall_store::{company, project, task};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use crate::catalog::{ProjectCommand, ProjectService};
use crate::component::{ProjectComponentCatalogService, ProjectComponentCommand};
use crate::knowledge::{
    KnowledgeChangeService, KnowledgeChangesView, KnowledgeDecisionService, KnowledgeTrialService, KnowledgeVersionService, KnowledgeWriters,
};
use crate::section::{
    CoordinateCommand, CoordinateService, ProjectSectionCatalogService, ProjectSectionCommand, SectionContextService,
};

pub struct World {
    pub database: rekall_store::Database,
    pub project_id: Id,
    pub setup_id: Id,
    pub component_id: Id,
    pub task_id: Id,
    pub writers: KnowledgeWriters,
    pub proposals: KnowledgeProposalService,
    pub changes: KnowledgeChangeService,
    pub decisions: KnowledgeDecisionService,
    pub trials: KnowledgeTrialService,
    pub versions: KnowledgeVersionService,
}

pub async fn world() -> World {
    let database = rekall_store::open_temporary().await.unwrap();
    let ctx = Ctx::new(database.conn.clone(), EventBus::new());
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(&database.conn).await.unwrap();
    let writers = KnowledgeWriters {
        pages: ProjectSectionCatalogService::new(ctx.clone()),
        contexts: SectionContextService::new(ctx.clone()),
        coordinates: CoordinateService::new(ctx.clone()),
        components: ProjectComponentCatalogService::new(ctx.clone()),
        projects: ProjectService::new(ctx.clone(), GitRepositoryInspector, PullRequestFlowService),
    };
    let project = ProjectCommand {
        label: Some("vega".into()), title: Some("Vega".into()), task_key: Some("VG".into()), company_id: Some(company.id),
        blueprint_markdown: Some("The brief.".into()), ..ProjectCommand::default()
    };
    let project_id = writers.projects.create(project).await.unwrap().id;
    let mut monitor = task::Model::new("monitor".into(), "Monitor".into(), project_id, now);
    monitor.code = "VG-12".into();
    monitor.clone().into_active_model().insert(&database.conn).await.unwrap();
    let setup = ProjectSectionCommand { title: Some("Setup".into()), body_markdown: Some("Install staging.".into()), context_id: None };
    let setup_id = writers.pages.create(project_id, setup).await.unwrap().id;
    let local = CoordinateCommand {
        section_id: Some(setup_id.to_string()), name: Some("Local API".into()), address: Some("http://localhost:8080".into()),
        environment: Some("local".into()), ..CoordinateCommand::default()
    };
    writers.coordinates.create(project_id, local).await.unwrap();
    let api = ProjectComponentCommand {
        name: Some("api".into()), folder: Some("/work/api".into()), summary: Some("Takes payments.".into()),
        description: Some("About the api.".into()),
    };
    let component_id = writers.components.create(project_id, api).await.unwrap().id;
    let changes = KnowledgeChangeService::new(ctx.clone());
    World {
        proposals: KnowledgeProposalService::new(ctx.clone()),
        decisions: KnowledgeDecisionService::new(ctx.clone(), changes.clone(), writers.clone()),
        trials: KnowledgeTrialService::new(ctx.clone(), changes.clone(), writers.clone()),
        versions: KnowledgeVersionService::new(ctx, writers.clone()),
        changes,
        writers,
        database,
        project_id,
        setup_id,
        component_id,
        task_id: monitor.id,
    }
}

impl World {
    /// Records the edits from `VG-12` and answers the change ids in their order.
    pub async fn propose(&self, edits: Vec<ProposedEdit>) -> Vec<Id> {
        let changes = edits.into_iter().map(|edit| ProposedChange { edit, reason: Some("VG-12".into()), sources: vec![] }).collect();
        let proposal = KnowledgeProposal { changes, covered: vec![], replace: false, restructure: false };
        let proposed = self.proposals.propose(None, Some("VG-12"), proposal).await.unwrap();
        proposed.recorded.into_iter().map(|one| one.change.id).collect()
    }

    /// Records the edits as one restructure and answers its run id with the change ids in their order.
    pub async fn propose_restructure(&self, edits: Vec<ProposedEdit>) -> (Id, Vec<Id>) {
        let changes = edits.into_iter().map(|edit| ProposedChange { edit, reason: Some("Said twice.".into()), sources: vec![] }).collect();
        let proposal = KnowledgeProposal { changes, covered: vec![], replace: false, restructure: true };
        let proposed = self.proposals.propose(Some(&ProjectRef::bare("vega")), None, proposal).await.unwrap();
        let run_id = proposed.recorded[0].change.run_id.expect("a restructure's changes share a run");
        (run_id, proposed.recorded.into_iter().map(|one| one.change.id).collect())
    }

    pub async fn listed(&self) -> KnowledgeChangesView {
        self.changes.list(self.project_id).await.unwrap()
    }

    pub async fn project(&self) -> project::Model {
        repo::project::require(&self.database.conn, self.project_id).await.unwrap()
    }

    /// Every page as `(title, area, body)`, in the order shown.
    pub async fn pages(&self) -> Vec<(String, String, String)> {
        let db = &self.database.conn;
        let mut pages = Vec::new();
        for page in repo::project_section::list_of_project(db, self.project_id).await.unwrap() {
            let area = repo::section_context::require(db, page.context_id).await.unwrap().title;
            pages.push((page.title, area, page.body_markdown));
        }
        pages
    }

    pub async fn areas(&self) -> Vec<String> {
        let contexts = repo::section_context::list_of_project(&self.database.conn, self.project_id).await.unwrap();
        contexts.into_iter().map(|context| context.title).collect()
    }

    /// Every entry as `(page title, name, address)`.
    pub async fn entries(&self) -> Vec<(String, String, String)> {
        let db = &self.database.conn;
        let mut entries = Vec::new();
        for entry in repo::section_coordinate::list_of_project(db, self.project_id).await.unwrap() {
            let page = repo::project_section::require(db, entry.section_id).await.unwrap();
            entries.push((page.title, entry.name, entry.address));
        }
        entries
    }

    pub async fn edit_setup_by_hand(&self) {
        let command = ProjectSectionCommand { body_markdown: Some("Edited by hand.".into()), ..ProjectSectionCommand::default() };
        self.writers.pages.update(self.setup_id, command).await.unwrap();
    }
}

pub fn page(action: KnowledgeAction, title: &str, body: Option<&str>) -> ProposedEdit {
    ProposedEdit::Page(PageEdit { action, title: Some(title.into()), new_title: None, area: None, body: body.map(str::to_string) })
}

pub fn placed_page(action: KnowledgeAction, title: &str, new_title: Option<&str>, area: &str, body: Option<&str>) -> ProposedEdit {
    ProposedEdit::Page(PageEdit {
        action, title: Some(title.into()), new_title: new_title.map(str::to_string), area: Some(area.into()), body: body.map(str::to_string),
    })
}

pub fn entry(action: KnowledgeAction, name: &str, environment: &str, page: Option<&str>, address: Option<&str>) -> ProposedEdit {
    ProposedEdit::Coordinate(CoordinateEdit {
        action, name: Some(name.into()), environment: Some(environment.into()), page: page.map(str::to_string),
        address: address.map(str::to_string), note: None, connection: None,
    })
}

pub fn component(action: KnowledgeAction, summary: Option<&str>) -> ProposedEdit {
    ProposedEdit::Component(ComponentEdit {
        action, name: Some("api".into()), folder: None, summary: summary.map(str::to_string), description: None,
    })
}

pub fn blueprint(body: &str) -> ProposedEdit {
    ProposedEdit::Blueprint(BlueprintEdit { action: KnowledgeAction::Rewrite, body: Some(body.into()) })
}
