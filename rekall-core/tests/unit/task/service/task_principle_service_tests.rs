use rekall_store::repository as repo;

use crate::step::{PrincipleLoadService, Staging};
use crate::task::{TaskPrincipleService, TaskStreamEvent};

use crate::step::principle_world::{named, rust_world, step, World};

fn service(world: &World) -> TaskPrincipleService {
    TaskPrincipleService::new(world.ctx.clone(), PrincipleLoadService::new(world.ctx.clone(), world.steps.clone()))
}

fn announced_task(world: &World, events: &mut tokio::sync::broadcast::Receiver<crate::PublishedEvent>) -> bool {
    let mut found = false;
    while let Ok(event) = events.try_recv() {
        found |= event.downcast::<TaskStreamEvent>().is_some_and(|event| event.task_id == world.task_id);
    }
    found
}

#[tokio::test]
async fn a_task_with_no_steps_keeps_the_names_itself_and_is_announced() {
    let world = rust_world().await;
    let mut events = world.ctx.events.subscribe();

    let loaded = service(&world).load(Some("vega"), "alpha", None, &named(&["Rust"])).await.unwrap();

    assert_eq!(loaded.step_number, None);
    let rows = repo::task_principle_set::list_of_task(&world.database.conn, world.task_id).await.unwrap();
    assert_eq!(rows.iter().map(|row| row.step_id).collect::<Vec<_>>(), [None]);
    assert!(announced_task(&world, &mut events));
}

#[tokio::test]
async fn names_a_step_takes_leave_the_task_unannounced() {
    let world = rust_world().await;
    let none = named(&[]);
    world.steps.propose(Some("vega"), "alpha", step("Wire", Some(&none)), Staging::Ready).await.unwrap();
    let mut events = world.ctx.events.subscribe();

    service(&world).load(Some("vega"), "alpha", None, &named(&["Rust"])).await.unwrap();

    assert!(!announced_task(&world, &mut events));
}
