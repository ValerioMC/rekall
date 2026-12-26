use std::sync::Arc;

use super::*;

#[test]
fn the_listener_is_freed_by_its_last_event_and_not_before() {
    let memory = Arc::new(());
    let held = memory.clone();
    let context = lend_listener::<&str>(Box::new(move |event| Arc::strong_count(&held) == 2 && event != "stop"));

    assert!(unsafe { tell_listener(context, "go on", false) });
    assert!(!unsafe { tell_listener(context, "stop", false) });
    assert_eq!(Arc::strong_count(&memory), 2);

    assert!(unsafe { tell_listener(context, "last", true) });
    assert_eq!(Arc::strong_count(&memory), 1);
}
