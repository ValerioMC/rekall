use rekall_kernel::Instant;
use rekall_store::{company, project, ProjectStatus};
use sea_orm::{ActiveModelTrait, DatabaseConnection, IntoActiveModel};

use super::*;
use crate::EventBus;

struct Library {
    database: rekall_store::Database,
    service: ProjectPrincipleService,
    vega: project::Model,
    rust: principle_set::Model,
    modules: principle::Model,
    methods: principle::Model,
}

impl Library {
    /// The set Rust application with two principles, and a project that has chosen nothing.
    async fn new() -> Self {
        let database = rekall_store::open_temporary().await.unwrap();
        let service = ProjectPrincipleService::new(Ctx::new(database.conn.clone(), EventBus::new()));
        let vega = a_project(&database.conn).await;
        let rust = a_set(&database.conn, "Rust application").await;
        let modules = a_principle(&database.conn, Some(rust.id), None, "How to divide modules").await;
        let methods = a_principle(&database.conn, Some(rust.id), None, "How to define a method").await;
        Self { database, service, vega, rust, modules, methods }
    }

    async fn adopt(&self, set_ids: &[Id]) {
        repo::project_principle_set::replace_of_project(&self.database.conn, self.vega.id, set_ids).await.unwrap();
    }

    async fn pick(&self, principle_ids: &[Id]) {
        repo::project_principle::replace_of_project(&self.database.conn, self.vega.id, principle_ids).await.unwrap();
    }

    async fn applying(&self) -> Vec<PrincipleGroupView> {
        self.service.of_project(self.vega.id).await.unwrap()
    }
}

#[tokio::test]
async fn an_adopted_set_gives_all_its_principles() {
    let library = Library::new().await;
    library.adopt(&[library.rust.id]).await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(&library.rust, true, &[&library.modules, &library.methods])]);
}

#[tokio::test]
async fn a_picked_principle_comes_without_the_rest_of_its_set() {
    let library = Library::new().await;
    library.pick(&[library.modules.id]).await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(&library.rust, false, &[&library.modules])]);
}

#[tokio::test]
async fn a_pick_from_an_adopted_set_appears_once() {
    let library = Library::new().await;
    library.adopt(&[library.rust.id]).await;
    library.pick(&[library.modules.id]).await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(&library.rust, true, &[&library.modules, &library.methods])]);
}

#[tokio::test]
async fn adopted_sets_come_first_then_picked_ones_then_the_projects_own() {
    let library = Library::new().await;
    let db = &library.database.conn;
    let web = a_set(db, "Web application").await;
    let routes = a_principle(db, Some(web.id), None, "How to name a route").await;
    let channel = a_principle(db, None, Some(library.vega.id), "How to name a telemetry channel").await;
    a_set(db, "Empty").await;
    library.adopt(&[web.id]).await;
    library.pick(&[library.methods.id]).await;

    let groups = library.applying().await;

    let own = PrincipleGroupView { origin: PrincipleOrigin::Project, principles: vec![PrincipleView::of(&channel)] };
    assert_eq!(groups, [set_group(&web, true, &[&routes]), set_group(&library.rust, false, &[&library.methods]), own]);
}

#[tokio::test]
async fn the_projects_own_principles_need_no_choice() {
    let library = Library::new().await;
    let channel = a_principle(&library.database.conn, None, Some(library.vega.id), "How to name a telemetry channel").await;

    let groups = library.applying().await;

    assert_eq!(groups, [PrincipleGroupView { origin: PrincipleOrigin::Project, principles: vec![PrincipleView::of(&channel)] }]);
}

#[tokio::test]
async fn a_project_that_chose_nothing_and_wrote_nothing_has_no_groups() {
    let library = Library::new().await;

    assert!(library.applying().await.is_empty());
}

#[tokio::test]
async fn an_adopted_set_with_no_principles_gives_no_group() {
    let library = Library::new().await;
    let empty = a_set(&library.database.conn, "Empty").await;
    library.adopt(&[empty.id]).await;

    assert!(library.applying().await.is_empty());
}

fn set_group(set: &principle_set::Model, adopted: bool, principles: &[&principle::Model]) -> PrincipleGroupView {
    PrincipleGroupView { origin: set_origin(set, adopted), principles: principles.iter().map(|principle| PrincipleView::of(principle)).collect() }
}

async fn a_project(db: &DatabaseConnection) -> project::Model {
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let vega = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active, icon: "folder".into(), description: None,
        blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: false, review_session_writes: false, auto_approve_steps: false, live_preview: false,
        task_key: "VG".into(), company_id: company.id, created_at: now, updated_at: now,
    };
    vega.clone().into_active_model().insert(db).await.unwrap();
    vega
}

async fn a_set(db: &DatabaseConnection, name: &str) -> principle_set::Model {
    let now = Instant::now();
    let set = principle_set::Model { id: Id::random(), parent_id: None, name: name.into(), description: None, created_at: now, updated_at: now };
    set.clone().into_active_model().insert(db).await.unwrap();
    set
}

async fn a_principle(db: &DatabaseConnection, set_id: Option<Id>, project_id: Option<Id>, title: &str) -> principle::Model {
    let now = Instant::now();
    let topic_id = repo::principle_topic::last(db).await.unwrap().id;
    let principle = principle::Model { id: Id::random(), set_id, project_id, topic_id, title: title.into(), body_markdown: format!("{title}."), created_at: now, updated_at: now };
    principle.clone().into_active_model().insert(db).await.unwrap();
    principle
}
