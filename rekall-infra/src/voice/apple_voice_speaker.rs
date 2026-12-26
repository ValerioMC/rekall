use std::ffi::{CString, c_char, c_void};
use std::ptr;

use rekall_core::voice::{
    SpeakerVoice, SpeechEvent, SpeechEvents, SpeechSpeed, Utterance, VoiceLanguage, VoiceQuality, VoiceSpeaker,
};

use super::native_listener::{NativeNotify, copied_text, lend_listener, tell_listener};
use super::native_locale::native_locale;

type ReceiveVoice = extern "C" fn(*mut c_void, *const c_char, *const c_char, u8);

unsafe extern "C" {
    fn rekall_speech_voices(language: *const c_char, context: *mut c_void, receive: ReceiveVoice);
    fn rekall_speech_speak(
        text: *const c_char,
        language: *const c_char,
        voice: *const c_char,
        rate: f32,
        context: *mut c_void,
        notify: NativeNotify,
    );
    fn rekall_speech_silence();
}

pub struct AppleVoiceSpeaker;

impl VoiceSpeaker for AppleVoiceSpeaker {
    fn voices(&self, language: VoiceLanguage) -> Vec<SpeakerVoice> {
        let mut voices: Vec<SpeakerVoice> = Vec::new();
        let context = ptr::from_mut(&mut voices).cast();
        unsafe { rekall_speech_voices(native_locale(language).as_ptr(), context, receive_voice) }
        voices
    }

    fn speak(&self, utterance: Utterance, events: SpeechEvents) {
        let text = native_text(&utterance.text);
        let voice = utterance.voice_id.as_deref().map(native_text);
        unsafe {
            rekall_speech_speak(
                text.as_ptr(),
                native_locale(utterance.language).as_ptr(),
                voice.as_ref().map_or(ptr::null(), |id| id.as_ptr()),
                rate_of(utterance.speed),
                lend_listener(events),
                receive_event,
            )
        }
    }

    fn silence(&self) {
        unsafe { rekall_speech_silence() }
    }
}

fn native_text(text: &str) -> CString {
    CString::new(text.replace('\0', "")).expect("every NUL was just removed")
}

fn rate_of(speed: SpeechSpeed) -> f32 {
    match speed {
        SpeechSpeed::Slower => 0.32,
        SpeechSpeed::Normal => 0.5,
        SpeechSpeed::Faster => 0.53,
        SpeechSpeed::Fastest => 0.59,
    }
}

extern "C" fn receive_voice(voices: *mut c_void, id: *const c_char, name: *const c_char, quality: u8) {
    let voices = unsafe { &mut *voices.cast::<Vec<SpeakerVoice>>() };
    voices.push(SpeakerVoice {
        id: unsafe { copied_text(id) },
        name: unsafe { copied_text(name) },
        quality: decode_quality(quality),
    });
}

fn decode_quality(quality: u8) -> VoiceQuality {
    match quality {
        3 => VoiceQuality::Premium,
        2 => VoiceQuality::Enhanced,
        _ => VoiceQuality::Basic,
    }
}

extern "C" fn receive_event(context: *mut c_void, kind: u8, text: *const c_char) -> bool {
    let event = decode_event(kind, || unsafe { copied_text(text) });
    unsafe { tell_listener(context, event, matches!(kind, 1..=3)) }
}

fn decode_event(kind: u8, text: impl FnOnce() -> String) -> SpeechEvent {
    match kind {
        0 => SpeechEvent::Started,
        1 => SpeechEvent::Finished,
        2 => SpeechEvent::Silenced,
        3 => SpeechEvent::Failed(text()),
        _ => SpeechEvent::Failed("The macOS voice returned an unknown event.".into()),
    }
}

#[cfg(test)]
#[path = "../../tests/unit/voice/apple_voice_speaker_tests.rs"]
mod tests;
