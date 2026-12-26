use std::sync::mpsc::{TryRecvError, channel};

use super::*;

#[test]
fn native_events_keep_provisional_and_final_text_distinct() {
    assert_eq!(
        decode_event(2, || "caffè".into()),
        VoiceEvent::Provisional("caffè".into())
    );
    assert_eq!(
        decode_event(3, || "caffè.".into()),
        VoiceEvent::Final("caffè.".into())
    );
    assert_eq!(decode_event(4, String::new), VoiceEvent::Finished);
}

#[test]
fn sound_and_quiet_reach_the_listener_and_do_not_end_the_run() {
    let (sender, heard) = channel();
    let context = lend_listener::<VoiceEvent>(Box::new(move |event| sender.send(event).is_ok()));
    let tell = |code| receive_event(context, code, c"".as_ptr());

    assert!(tell(6) && tell(7));
    assert_eq!(heard.try_recv(), Ok(VoiceEvent::Speaking));
    assert_eq!(heard.try_recv(), Ok(VoiceEvent::Quiet));
    assert_eq!(heard.try_recv(), Err(TryRecvError::Empty));

    assert!(tell(4));
    assert_eq!(heard.try_recv(), Ok(VoiceEvent::Finished));
    assert_eq!(heard.try_recv(), Err(TryRecvError::Disconnected));
}
