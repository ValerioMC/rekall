//! The queries whose rules live in SQL: label lookups, catalog order, and note and step search.

use rekall_kernel::{Id, Instant};
use rekall_store::{company, document, principle, principle_set, project, task, task_step, DocumentContextMode, ProjectStatus};
use rekall_store::repository as repo;
use sea_orm::{ActiveModelTrait, ConnectionTrait, IntoActiveModel};

async fn a_company(db: &impl ConnectionTrait, name: &str) -> company::Model {
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: name.into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    company
}

async fn a_project(db: &impl ConnectionTrait, company: &company::Model, label: &str) -> project::Model {
    let now = Instant::now();
    let project = project::Model {
        id: Id::random(), label: label.into(), title: label.into(), status: ProjectStatus::Active, icon: "folder".into(),
        description: None, blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: String::new(), company_id: company.id,
        created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    project
}

async fn a_task(db: &impl ConnectionTrait, project: &project::Model, label: &str) -> task::Model {
    let task = task::Model::new(label.into(), label.into(), project.id, Instant::now());
    task.clone().into_active_model().insert(db).await.unwrap();
    task
}

async fn a_note(db: &impl ConnectionTrait, title: &str, body: &str, on: &task::Model) -> document::Model {
    let now = Instant::now();
    let note = document::Model {
        id: Id::random(), task_id: on.id, position: 0, title: title.into(), kind: "notes".into(), body_markdown: body.into(),
        source_path: None, context_mode: DocumentContextMode::Full, created_at: now, updated_at: now,
    };
    note.clone().into_active_model().insert(db).await.unwrap();
    note
}

#[tokio::test]
async fn a_code_finds_its_task_whatever_the_case_it_is_typed_in() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let mut report = task::Model::new("report-builder".into(), "Report".into(), vega.id, Instant::now());
    report.assign_code("VG", 1);
    report.clone().into_active_model().insert(db).await.unwrap();

    assert_eq!(repo::task::find_by_code(db, "vg-1").await.unwrap(), Some(report));
    assert_eq!(repo::task::find_by_code(db, "VG-2").await.unwrap(), None);
    assert_eq!(repo::project::find_by_anchor(db, "acme", "Vega").await.unwrap(), Some(vega));
}

#[tokio::test]
async fn the_next_number_is_one_past_the_highest_of_the_project() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    assert_eq!(repo::task::next_number(db, vega.id).await.unwrap(), 1);
    for number in [1, 2, 5] {
        let mut task = task::Model::new(format!("task-{number}"), "Task".into(), vega.id, Instant::now());
        task.assign_code("VG", number);
        task.into_active_model().insert(db).await.unwrap();
    }
    assert_eq!(repo::task::next_number(db, vega.id).await.unwrap(), 6);
}

#[tokio::test]
async fn changing_a_key_writes_every_code_of_the_project_again() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let mut task = task::Model::new("report".into(), "Report".into(), vega.id, Instant::now());
    task.assign_code("VG", 3);
    task.clone().into_active_model().insert(db).await.unwrap();

    repo::task::recode_project(db, vega.id, "VEGA").await.unwrap();

    assert_eq!(repo::task::require(db, task.id).await.unwrap().code, "VEGA-3");
}

#[tokio::test]
async fn the_catalog_lists_projects_by_company_name_then_label() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let globex = a_company(db, "Globex").await;
    let acme = a_company(db, "Acme").await;
    a_project(db, &globex, "alpha").await;
    a_project(db, &acme, "zeta").await;
    a_project(db, &acme, "beta").await;

    let order: Vec<String> = repo::project::list_in_catalog_order(db).await.unwrap().into_iter().map(|p| p.label).collect();

    assert_eq!(order, ["beta", "zeta", "alpha"]);
}

#[tokio::test]
async fn note_search_takes_percent_and_underscore_literally() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let task = a_task(db, &vega, "report").await;
    a_note(db, "Budget", "Spend 100% of it", &task).await;
    a_note(db, "Cluster", "Nothing about money", &task).await;

    let found: Vec<String> = repo::document::search_by_title(db, "100%").await.unwrap().into_iter().map(|d| d.title).collect();
    let wildcard: Vec<String> = repo::document::search_by_title(db, "c_uster").await.unwrap().into_iter().map(|d| d.title).collect();

    assert_eq!(found, ["Budget"]);
    assert!(wildcard.is_empty(), "an underscore matches only an underscore");
}

#[tokio::test]
async fn step_search_finds_a_term_written_only_in_the_guide() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let task = a_task(db, &vega, "report").await;
    let mut step = task_step::Model::new(task.id, "Aggregate the rows".into(), 0, Instant::now());
    step.guide_markdown = Some("Monthly totals feed the Report header".into());
    step.body_markdown = Some("Sum by month".into());
    step.clone().into_active_model().insert(db).await.unwrap();

    let found: Vec<String> = repo::task_step::search(db, "report HEADER", 10).await.unwrap().into_iter().map(|s| s.title).collect();

    assert_eq!(found, ["Aggregate the rows"]);
}

#[tokio::test]
async fn a_projects_notes_are_those_on_its_tasks() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let other = a_project(db, &acme, "other").await;
    let first = a_task(db, &vega, "first").await;
    let second = a_task(db, &vega, "second").await;
    let elsewhere = a_task(db, &other, "elsewhere").await;
    a_note(db, "First", "x", &first).await;
    a_note(db, "Second", "x", &second).await;
    a_note(db, "Elsewhere", "x", &elsewhere).await;

    let mut notes: Vec<String> = repo::document::list_on_project_tasks(db, vega.id).await.unwrap().into_iter().map(|d| d.title).collect();
    notes.sort();

    assert_eq!(notes, ["First", "Second"]);
}

async fn a_principle_set(db: &impl ConnectionTrait) -> principle_set::Model {
    let now = Instant::now();
    let set = principle_set::Model { id: Id::random(), parent_id: None, name: "Rust application".into(), description: None, general: false, file_patterns: None, package_names: None, created_at: now, updated_at: now };
    set.clone().into_active_model().insert(db).await.unwrap();
    set
}

async fn a_principle_of(db: &impl ConnectionTrait, set_id: Option<Id>, project_id: Option<Id>) -> principle::Model {
    let now = Instant::now();
    let topic_id = repo::principle_topic::last(db).await.unwrap().id;
    principle::Model { id: Id::random(), set_id, project_id, topic_id, title: "How to divide modules".into(), body_markdown: "One per domain.".into(), created_at: now, updated_at: now }
}

async fn a_shared_principle(db: &impl ConnectionTrait, set: &principle_set::Model) -> principle::Model {
    let principle = a_principle_of(db, Some(set.id), None).await;
    principle.clone().into_active_model().insert(db).await.unwrap();
    principle
}

#[tokio::test]
async fn a_principle_has_exactly_one_owner() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let set = a_principle_set(db).await;

    assert!(a_principle_of(db, Some(set.id), Some(vega.id)).await.into_active_model().insert(db).await.is_err());
    assert!(a_principle_of(db, None, None).await.into_active_model().insert(db).await.is_err());
    assert!(a_principle_of(db, None, Some(vega.id)).await.into_active_model().insert(db).await.is_ok());
}

#[tokio::test]
async fn deleting_a_set_takes_its_principles_adoptions_and_picks() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let orion = a_project(db, &acme, "orion").await;
    let set = a_principle_set(db).await;
    let modules = a_shared_principle(db, &set).await;
    repo::project_principle_set::replace_of_project(db, vega.id, &[set.id]).await.unwrap();
    repo::project_principle::replace_of_project(db, orion.id, &[modules.id]).await.unwrap();

    set.clone().into_active_model().delete(db).await.unwrap();

    assert_eq!(repo::principle::find_by_id(db, modules.id).await.unwrap(), None);
    assert!(repo::project_principle_set::set_ids_of_project(db, vega.id).await.unwrap().is_empty());
    assert!(repo::project_principle::principle_ids_of_project(db, orion.id).await.unwrap().is_empty());
}

#[tokio::test]
async fn the_projects_using_a_principle_are_found_through_a_pick_and_through_its_set() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let orion = a_project(db, &acme, "orion").await;
    a_project(db, &acme, "lyra").await;
    let set = a_principle_set(db).await;
    let modules = a_shared_principle(db, &set).await;
    repo::project_principle_set::replace_of_project(db, vega.id, &[set.id]).await.unwrap();
    repo::project_principle::replace_of_project(db, orion.id, &[modules.id, modules.id]).await.unwrap();
    repo::project_principle::replace_of_project(db, vega.id, &[modules.id]).await.unwrap();

    let using = repo::project_principle::projects_using(db, &modules).await.unwrap();

    let mut labels: Vec<String> = using.into_iter().map(|project| project.label).collect();
    labels.sort();
    assert_eq!(labels, ["orion", "vega"]);
}

#[tokio::test]
async fn replacing_a_choice_with_nothing_leaves_nothing() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let set = a_principle_set(db).await;
    let modules = a_shared_principle(db, &set).await;
    repo::project_principle_set::replace_of_project(db, vega.id, &[set.id]).await.unwrap();
    repo::project_principle::replace_of_project(db, vega.id, &[modules.id]).await.unwrap();
    assert_eq!(repo::project_principle_set::set_ids_of_project(db, vega.id).await.unwrap(), [set.id]);
    assert_eq!(repo::principle::list_picked(db, vega.id).await.unwrap(), [modules]);

    repo::project_principle_set::replace_of_project(db, vega.id, &[]).await.unwrap();
    repo::project_principle::replace_of_project(db, vega.id, &[]).await.unwrap();

    assert!(repo::project_principle_set::set_ids_of_project(db, vega.id).await.unwrap().is_empty());
    assert!(repo::principle::list_picked(db, vega.id).await.unwrap().is_empty());
}

#[tokio::test]
async fn what_a_project_leaves_out_is_replaced_whole() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let set = a_principle_set(db).await;
    let modules = a_shared_principle(db, &set).await;
    let methods = a_shared_principle(db, &set).await;
    repo::project_principle_exclusion::replace_of_project(db, vega.id, &[modules.id, modules.id]).await.unwrap();

    repo::project_principle_exclusion::replace_of_project(db, vega.id, &[methods.id]).await.unwrap();

    assert_eq!(repo::project_principle_exclusion::principle_ids_of_project(db, vega.id).await.unwrap(), [methods.id]);
    assert!(repo::project_principle_exclusion::project_ids_excluding(db, modules.id).await.unwrap().is_empty());
    assert_eq!(repo::project_principle_exclusion::project_ids_excluding(db, methods.id).await.unwrap(), [vega.id]);
}

#[tokio::test]
async fn a_project_that_leaves_a_principle_out_no_longer_counts_as_using_it() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let acme = a_company(db, "Acme").await;
    let vega = a_project(db, &acme, "vega").await;
    let orion = a_project(db, &acme, "orion").await;
    let set = a_principle_set(db).await;
    let modules = a_shared_principle(db, &set).await;
    repo::project_principle_set::replace_of_project(db, vega.id, &[set.id]).await.unwrap();
    repo::project_principle_set::replace_of_project(db, orion.id, &[set.id]).await.unwrap();

    repo::project_principle_exclusion::replace_of_project(db, vega.id, &[modules.id]).await.unwrap();

    let using = repo::project_principle::projects_using(db, &modules).await.unwrap();
    assert_eq!(using.into_iter().map(|project| project.label).collect::<Vec<_>>(), ["orion"]);
}

#[tokio::test]
async fn the_frameworks_of_a_language_are_listed_without_the_others() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let rust = a_principle_set(db).await;
    let typescript = a_principle_set(db).await;
    let tauri = a_framework(db, &rust).await;
    a_framework(db, &typescript).await;

    assert_eq!(repo::principle_set::list_frameworks_of(db, rust.id).await.unwrap(), [tauri]);
}

async fn a_framework(db: &impl ConnectionTrait, language: &principle_set::Model) -> principle_set::Model {
    let now = Instant::now();
    let framework = principle_set::Model { id: Id::random(), parent_id: Some(language.id), name: "Tauri".into(), description: None, general: false, file_patterns: None, package_names: None, created_at: now, updated_at: now };
    framework.clone().into_active_model().insert(db).await.unwrap();
    framework
}
