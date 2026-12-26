use rekall_app::voice::apple_voice;

const NATIVE_CALLS: &str = include_str!("native_calls.js");
const DICTATION: &str = include_str!("voice_bridge.js");
const SPEECH: &str = include_str!("speech_bridge.js");

pub fn voice_script() -> String {
    script_for(apple_voice().available())
}

fn script_for(can_dictate: bool) -> String {
    let dictation = if can_dictate { DICTATION } else { "" };
    format!("(function () {{\n{NATIVE_CALLS}\n{dictation}\n{SPEECH}\n}})();\n")
}

#[cfg(test)]
#[path = "../../tests/unit/voice/voice_script_tests.rs"]
mod tests;
