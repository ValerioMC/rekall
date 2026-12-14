use super::*;
use rekall_core::step::StepStreamEvent;
use rekall_core::wrapup::WrapupStreamEvent;

#[tokio::test]
async fn each_open_connection_is_counted_then_dropped_when_the_app_closes() {
    let stream = StepEventStream::new(EventBus::new());
    let _a = stream.open();
    let _b = stream.open();
    let _c = stream.open();
    assert_eq!(stream.client_count(), 3);
    stream.release_on_shutdown();
    assert_eq!(stream.client_count(), 0, "graceful shutdown must find nothing holding a request open");
}

#[tokio::test]
async fn a_change_after_shutdown_reaches_nobody_and_does_not_fail() {
    let bus = EventBus::new();
    let stream = StepEventStream::new(bus.clone());
    let _open = stream.open();
    stream.release_on_shutdown();
    bus.publish(StepStreamEvent { task_id: rekall_kernel::Id::random(), steps: vec![] });
    bus.publish(WrapupStreamEvent { task_id: rekall_kernel::Id::random(), wrapup: None, deleted: true });
    assert_eq!(stream.client_count(), 0);
}

#[tokio::test]
async fn shutdown_with_no_console_connected_or_twice_is_harmless() {
    let stream = StepEventStream::new(EventBus::new());
    stream.release_on_shutdown();
    let _open = stream.open();
    stream.release_on_shutdown();
    stream.release_on_shutdown();
    assert_eq!(stream.client_count(), 0);
}

async fn next_frame(body: &mut axum::body::BodyDataStream) -> String {
    let bytes = body.next().await.expect("the feed is still open").expect("the body is readable");
    String::from_utf8(bytes.to_vec()).expect("a frame is text")
}

#[tokio::test]
async fn a_feed_held_behind_the_ring_buffer_gets_a_resync_frame_then_delivery_resumes() {
    let bus = EventBus::new();
    let stream = StepEventStream::new(bus.clone());
    let mut body = stream.open().into_body().into_data_stream();
    assert_eq!(next_frame(&mut body).await, "event:open\ndata:ready\n\n");

    // The bus keeps 4096 events: one more than that pushes the unread ones out.
    for _ in 0..4100 {
        bus.publish(StepStreamEvent { task_id: rekall_kernel::Id::random(), steps: vec![] });
    }
    assert_eq!(next_frame(&mut body).await, "event:resync\ndata:steps\n\n");

    // The 4096 events the bus still holds follow the gap, and then the feed is current again.
    for _ in 0..4096 {
        assert!(next_frame(&mut body).await.starts_with("event:steps\n"));
    }
    let marked = rekall_kernel::Id::random();
    bus.publish(StepStreamEvent { task_id: marked, steps: vec![] });
    let frame = next_frame(&mut body).await;
    assert!(frame.starts_with("event:steps\n") && frame.contains(&marked.to_string()), "regular delivery resumes: {frame}");
}
