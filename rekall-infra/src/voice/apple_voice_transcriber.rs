use std::ffi::{CStr, c_char, c_void};

use rekall_core::voice::{VoiceEvent, VoiceEvents, VoiceLanguage, VoiceTranscriber};

type NativeEvent = extern "C" fn(*mut c_void, u8, *const c_char) -> bool;

unsafe extern "C" {
    fn rekall_voice_available() -> bool;
    fn rekall_voice_start(locale: *const c_char, context: *mut c_void, notify: NativeEvent);
    fn rekall_voice_stop(finalize: bool);
}

pub struct AppleVoiceTranscriber;

impl VoiceTranscriber for AppleVoiceTranscriber {
    fn available(&self) -> bool {
        unsafe { rekall_voice_available() }
    }

    fn start(&self, language: VoiceLanguage, events: VoiceEvents) {
        let locale = match language {
            VoiceLanguage::Italian => c"it-IT",
            VoiceLanguage::English => c"en-US",
        };
        let context = Box::into_raw(Box::new(events)).cast();
        unsafe { rekall_voice_start(locale.as_ptr(), context, receive_event) }
    }

    fn stop(&self) {
        unsafe { rekall_voice_stop(true) }
    }

    fn cancel(&self) {
        unsafe { rekall_voice_stop(false) }
    }
}

/// Swift borrows its text for this call and transfers the callback allocation back on the terminal event.
extern "C" fn receive_event(context: *mut c_void, kind: u8, text: *const c_char) -> bool {
    let context = context.cast::<VoiceEvents>();
    let event = decode_event(kind, || {
        unsafe { CStr::from_ptr(text) }
            .to_string_lossy()
            .into_owned()
    });
    if matches!(kind, 4 | 5) {
        let listener = unsafe { Box::from_raw(context) };
        return listener(event);
    }
    (unsafe { &*context })(event)
}

fn decode_event(kind: u8, text: impl FnOnce() -> String) -> VoiceEvent {
    match kind {
        0 => VoiceEvent::Downloading,
        1 => VoiceEvent::Listening,
        2 => VoiceEvent::Provisional(text()),
        3 => VoiceEvent::Final(text()),
        4 => VoiceEvent::Finished,
        5 => VoiceEvent::Failed(text()),
        _ => VoiceEvent::Failed("Apple dictation returned an unknown event.".into()),
    }
}

#[cfg(test)]
#[path = "../../tests/unit/voice/apple_voice_transcriber_tests.rs"]
mod tests;
