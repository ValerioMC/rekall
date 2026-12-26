fn main() {
    // The bridges the console calls are app commands; naming them here generates the `allow-*`
    // permissions the capability grants to the page the server serves.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "pick_folder",
            "open_in_claude_code",
            "notify",
            "open_external_link",
            "close_window",
            "minimize_window",
            "toggle_maximize_window",
            "install_update",
            "answer_leave",
            "start_voice",
            "rest_voice",
            "stop_voice",
            "speech_voices",
            "speak",
            "silence",
            "open_voice_settings",
        ]),
    ))
    .expect("the Tauri build step");
}
