use std::ffi::CStr;

use rekall_core::voice::VoiceLanguage;

pub(super) fn native_locale(language: VoiceLanguage) -> &'static CStr {
    match language {
        VoiceLanguage::Italian => c"it-IT",
        VoiceLanguage::English => c"en-US",
    }
}
