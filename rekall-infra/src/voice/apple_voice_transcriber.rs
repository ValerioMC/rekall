use std::ffi::{c_char, c_void};

use rekall_core::voice::{VoiceEvent, VoiceEvents, VoiceLanguage, VoiceTranscriber};

use super::native_listener::{NativeNotify, copied_text, lend_listener, tell_listener};
use super::native_locale::native_locale;

unsafe extern "C" {
    fn rekall_voice_available() -> bool;
    fn rekall_voice_start(locale: *const c_char, context: *mut c_void, notify: NativeNotify);
    fn rekall_voice_rest(resting: bool);
    fn rekall_voice_stop(finalize: bool);
}

pub struct AppleVoiceTranscriber;

impl VoiceTranscriber for AppleVoiceTranscriber {
    fn available(&self) -> bool {
        unsafe { rekall_voice_available() }
    }

    fn start(&self, language: VoiceLanguage, events: VoiceEvents) {
        unsafe { rekall_voice_start(native_locale(language).as_ptr(), lend_listener(events), receive_event) }
    }

    fn rest(&self, resting: bool) {
        unsafe { rekall_voice_rest(resting) }
    }

    fn stop(&self) {
        unsafe { rekall_voice_stop(true) }
    }

    fn cancel(&self) {
        unsafe { rekall_voice_stop(false) }
    }
}

extern "C" fn receive_event(context: *mut c_void, kind: u8, text: *const c_char) -> bool {
    let event = decode_event(kind, || unsafe { copied_text(text) });
    unsafe { tell_listener(context, event, matches!(kind, 4 | 5)) }
}

fn decode_event(kind: u8, text: impl FnOnce() -> String) -> VoiceEvent {
    match kind {
        0 => VoiceEvent::Downloading,
        1 => VoiceEvent::Listening,
        2 => VoiceEvent::Provisional(text()),
        3 => VoiceEvent::Final(text()),
        4 => VoiceEvent::Finished,
        5 => VoiceEvent::Failed(text()),
        6 => VoiceEvent::Speaking,
        7 => VoiceEvent::Quiet,
        _ => VoiceEvent::Failed("Apple dictation returned an unknown event.".into()),
    }
}

#[cfg(test)]
#[path = "../../tests/unit/voice/apple_voice_transcriber_tests.rs"]
mod tests;
