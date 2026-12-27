use rekall_kernel::Instant;
use rekall_store::{company, project, ProjectStatus};
use sea_orm::{ActiveModelTrait, DatabaseConnection, IntoActiveModel};

use super::*;
use crate::principle::PrincipleView;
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

    async fn leave_out(&self, principle_ids: &[Id]) {
        repo::project_principle_exclusion::replace_of_project(&self.database.conn, self.vega.id, principle_ids).await.unwrap();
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

    assert_eq!(groups, [set_group(&library.rust, None, true, &[&library.modules, &library.methods])]);
}

#[tokio::test]
async fn a_picked_principle_comes_without_the_rest_of_its_set() {
    let library = Library::new().await;
    library.pick(&[library.modules.id]).await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(&library.rust, None, false, &[&library.modules])]);
}

#[tokio::test]
async fn a_pick_from_an_adopted_set_appears_once() {
    let library = Library::new().await;
    library.adopt(&[library.rust.id]).await;
    library.pick(&[library.modules.id]).await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(&library.rust, None, true, &[&library.modules, &library.methods])]);
}

#[tokio::test]
async fn a_language_comes_before_its_frameworks_and_the_projects_own_last_whatever_was_written_first() {
    let library = Library::new().await;
    let db = &library.database.conn;
    let channel = a_principle(db, None, Some(library.vega.id), "How to name a telemetry channel").await;
    let tauri = a_framework(db, &library.rust, "Tauri").await;
    let commands = a_principle(db, Some(tauri.id), None, "How to answer a command").await;
    a_set(db, "Empty").await;
    library.adopt(&[tauri.id, library.rust.id]).await;

    let groups = library.applying().await;

    let language = set_group(&library.rust, None, true, &[&library.modules, &library.methods]);
    let framework = set_group(&tauri, Some(&library.rust), true, &[&commands]);
    assert_eq!(groups, [language, framework, own_group(&[&channel])]);
}

#[tokio::test]
async fn a_framework_applies_without_its_language() {
    let library = Library::new().await;
    let db = &library.database.conn;
    let tauri = a_framework(db, &library.rust, "Tauri").await;
    let commands = a_principle(db, Some(tauri.id), None, "How to answer a command").await;
    library.pick(&[commands.id]).await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(&tauri, Some(&library.rust), false, &[&commands])]);
}

#[tokio::test]
async fn a_principle_left_out_is_missing_while_a_later_one_of_the_set_arrives() {
    let library = Library::new().await;
    library.adopt(&[library.rust.id]).await;
    library.leave_out(&[library.methods.id]).await;
    let errors = a_principle(&library.database.conn, Some(library.rust.id), None, "How to return an error").await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(&library.rust, None, true, &[&library.modules, &errors])]);
}

#[tokio::test]
async fn inside_a_group_principles_follow_their_topics_then_age() {
    let library = Library::new().await;
    let db = &library.database.conn;
    let topics = repo::principle_topic::list_in_order(db).await.unwrap();
    let layout = a_principle_under(db, &topics[0], library.rust.id, "Where a module lives").await;
    library.adopt(&[library.rust.id]).await;

    let groups = library.applying().await;

    let titles: Vec<&str> = groups[0].principles.iter().map(|principle| principle.title.as_str()).collect();
    assert_eq!(titles, ["Where a module lives", "How to divide modules", "How to define a method"]);
    assert_eq!((groups[0].principles[0].topic_id, groups[0].principles[0].topic.as_str()), (layout.topic_id, topics[0].name.as_str()));
}

#[tokio::test]
async fn the_projects_own_principles_need_no_choice() {
    let library = Library::new().await;
    let channel = a_principle(&library.database.conn, None, Some(library.vega.id), "How to name a telemetry channel").await;

    let groups = library.applying().await;

    assert_eq!(groups, [own_group(&[&channel])]);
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

fn set_group(
    set: &principle_set::Model,
    language: Option<&principle_set::Model>,
    adopted: bool,
    principles: &[&principle::Model],
) -> PrincipleGroupView {
    let language = language.map(|language| language.name.clone());
    let origin = PrincipleOrigin::Set { id: set.id, name: set.name.clone(), language, general: set.general, adopted };
    PrincipleGroupView { origin, principles: under_the_last_topic(principles) }
}

fn own_group(principles: &[&principle::Model]) -> PrincipleGroupView {
    PrincipleGroupView { origin: PrincipleOrigin::Project, principles: under_the_last_topic(principles) }
}

fn under_the_last_topic(principles: &[&principle::Model]) -> Vec<PrincipleView> {
    principles
        .iter()
        .map(|principle| PrincipleView {
            id: principle.id,
            topic_id: principle.topic_id,
            topic: "Other".into(),
            title: principle.title.clone(),
            body_markdown: principle.body_markdown.clone(),
            created_at: principle.created_at,
            updated_at: principle.updated_at,
        })
        .collect()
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
    let set = principle_set::Model { id: Id::random(), parent_id: None, name: name.into(), description: None, general: false, file_patterns: None, package_names: None, created_at: now, updated_at: now };
    set.clone().into_active_model().insert(db).await.unwrap();
    set
}

async fn a_framework(db: &DatabaseConnection, language: &principle_set::Model, name: &str) -> principle_set::Model {
    let now = Instant::now();
    let set = principle_set::Model { id: Id::random(), parent_id: Some(language.id), name: name.into(), description: None, general: false, file_patterns: None, package_names: None, created_at: now, updated_at: now };
    set.clone().into_active_model().insert(db).await.unwrap();
    set
}

async fn a_principle(db: &DatabaseConnection, set_id: Option<Id>, project_id: Option<Id>, title: &str) -> principle::Model {
    let topic = repo::principle_topic::last(db).await.unwrap();
    insert_principle(db, topic.id, set_id, project_id, title).await
}

async fn a_principle_under(db: &DatabaseConnection, topic: &rekall_store::principle_topic::Model, set_id: Id, title: &str) -> principle::Model {
    insert_principle(db, topic.id, Some(set_id), None, title).await
}

async fn insert_principle(db: &DatabaseConnection, topic_id: Id, set_id: Option<Id>, project_id: Option<Id>, title: &str) -> principle::Model {
    let now = Instant::now();
    let principle = principle::Model { id: Id::random(), set_id, project_id, topic_id, title: title.into(), body_markdown: format!("{title}."), created_at: now, updated_at: now };
    principle.clone().into_active_model().insert(db).await.unwrap();
    principle
}

#[tokio::test]
async fn general_applies_before_every_language() {
    let library = Library::new().await;
    let db = &library.database.conn;
    let ada = a_set(db, "Ada").await;
    let naming = a_principle(db, Some(ada.id), None, "How to name a package").await;
    let sets = repo::principle_set::list_oldest_first(db).await.unwrap();
    let general = sets.iter().find(|set| set.general).unwrap();
    let refusals = a_principle(db, Some(general.id), None, "Handle the refusals first").await;
    library.adopt(&[ada.id, general.id]).await;

    let groups = library.applying().await;

    assert_eq!(groups, [set_group(general, None, true, &[&refusals]), set_group(&ada, None, true, &[&naming])]);
}
