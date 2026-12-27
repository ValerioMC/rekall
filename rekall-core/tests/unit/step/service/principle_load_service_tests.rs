use rekall_kernel::RekallError;
use rekall_store::repository as repo;
use rekall_store::TaskStepState;
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use crate::step::{LoadedPrinciples, PrincipleLoadService, Staging, StepEdit};
use crate::{in_write, load};
use crate::principle::PrincipleOrigin;

use crate::step::principle_world::{named, rust_world, step, World};

async fn add_step(world: &World, title: &str, names: &[&str]) {
    let names = named(names);
    world.steps.propose(Some("vega"), "alpha", step(title, Some(&names)), Staging::Ready).await.unwrap();
}

async fn load(world: &World, step_ref: Option<&str>, names: &[&str]) -> rekall_kernel::Result<LoadedPrinciples> {
    let service = PrincipleLoadService::new(world.ctx.clone(), world.steps.clone());
    let names = named(names);
    in_write!(&world.ctx, |tx| {
        let task = load::resolve_task(tx.db(), Some("vega"), "alpha").await?;
        service.load_in(&mut tx, &task, step_ref, &names).await
    })
}

async fn names_of_each_step(world: &World) -> Vec<Vec<String>> {
    world.steps.find_by_task(world.task_id).await.unwrap().into_iter().map(|step| step.principles).collect()
}

fn sets_of(loaded: &LoadedPrinciples) -> Vec<&str> {
    let sets = loaded.groups.iter().map(|group| match &group.origin {
        PrincipleOrigin::Set { name, .. } => name.as_str(),
        PrincipleOrigin::Project => "the project's own",
    });
    sets.collect()
}

async fn move_to(world: &World, position: usize, state: TaskStepState) {
    let step_id = world.steps.find_by_task(world.task_id).await.unwrap()[position].id;
    let mut step = repo::task_step::find_by_id(&world.database.conn, step_id).await.unwrap().unwrap();
    step.mark_state(state);
    step.into_active_model().reset_all().update(&world.database.conn).await.unwrap();
}

#[tokio::test]
async fn the_names_go_on_the_first_open_step_and_a_framework_brings_its_language() {
    let world = rust_world().await;
    add_step(&world, "Wire", &[]).await;
    add_step(&world, "Route", &[]).await;

    let loaded = load(&world, None, &["rust/axum"]).await.unwrap();

    assert_eq!(loaded.step_number, Some(1));
    assert_eq!(sets_of(&loaded), ["Rust", "Axum"]);
    assert_eq!(names_of_each_step(&world).await, [vec!["Rust/Axum".to_string()], vec![]]);
}

#[tokio::test]
async fn the_running_step_is_taken_before_an_open_one_ahead_of_it() {
    let world = rust_world().await;
    add_step(&world, "Wire", &[]).await;
    add_step(&world, "Route", &[]).await;
    move_to(&world, 1, TaskStepState::Running).await;

    assert_eq!(load(&world, None, &["Rust"]).await.unwrap().step_number, Some(2));
}

#[tokio::test]
async fn a_named_step_takes_the_names_beside_those_it_holds() {
    let world = rust_world().await;
    add_step(&world, "Wire", &[]).await;
    add_step(&world, "Route", &["Rust"]).await;

    let loaded = load(&world, Some("Route"), &["Rust/Axum"]).await.unwrap();

    assert_eq!(loaded.step_number, Some(2));
    assert_eq!(sets_of(&loaded), ["Axum"]);
    assert_eq!(names_of_each_step(&world).await, [vec![], vec!["Rust".to_string(), "Rust/Axum".to_string()]]);
}

#[tokio::test]
async fn a_name_already_there_is_returned_again_and_stored_once() {
    let world = rust_world().await;
    add_step(&world, "Wire", &["Rust"]).await;

    let loaded = load(&world, None, &["Rust"]).await.unwrap();

    assert_eq!(sets_of(&loaded), ["Rust"]);
    assert_eq!(repo::task_principle_set::list_of_task(&world.database.conn, world.task_id).await.unwrap().len(), 1);
}

#[tokio::test]
async fn an_unknown_name_is_refused_with_the_names_there_are() {
    let world = rust_world().await;
    add_step(&world, "Wire", &[]).await;

    let refused = load(&world, None, &["Vue"]).await.unwrap_err();

    assert!(matches!(refused, RekallError::IllegalArgument(_)));
    assert!(refused.to_string().contains("Rust, Rust/Axum"), "{refused}");
    assert_eq!(names_of_each_step(&world).await, [Vec::<String>::new()]);
}

#[tokio::test]
async fn a_claimed_step_is_refused_and_so_is_a_checklist_with_nothing_left() {
    let world = rust_world().await;
    add_step(&world, "Wire", &[]).await;
    move_to(&world, 0, TaskStepState::Claimed).await;

    let named_step = load(&world, Some("1"), &["Rust"]).await.unwrap_err();
    let no_step = load(&world, None, &["Rust"]).await.unwrap_err();

    assert!(matches!(named_step, RekallError::Conflict(_)), "{named_step}");
    assert!(named_step.to_string().contains("'Wire' is claimed"), "{named_step}");
    assert!(matches!(no_step, RekallError::Conflict(_)), "{no_step}");
}

#[tokio::test]
async fn a_done_step_is_refused() {
    let world = rust_world().await;
    add_step(&world, "Wire", &[]).await;
    let step_id = world.steps.find_by_task(world.task_id).await.unwrap()[0].id;
    world.steps.edit(step_id, StepEdit { done: Some(true), ..StepEdit::default() }).await.unwrap();

    let refused = load(&world, Some("1"), &["Rust"]).await.unwrap_err();

    assert!(refused.to_string().contains("'Wire' is done"), "{refused}");
}
