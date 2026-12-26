use rekall_app::voice::{SpeakerVoice, SpeechEvent, SpeechService, Utterance, VoiceLanguage, apple_speech};
use tauri::{AppHandle, Manager, State, ipc::Channel};
use tauri_plugin_opener::OpenerExt;

const VOICE_SETTINGS: &str = "x-apple.systempreferences:com.apple.Accessibility-Settings.extension";

pub fn manage(app: &tauri::App) {
    app.manage(apple_speech());
}

#[tauri::command]
pub async fn speech_voices(app: AppHandle, language: VoiceLanguage) -> Result<Vec<SpeakerVoice>, String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<SpeechService>().voices(language))
        .await
        .map_err(|failure| format!("Could not list the voices of this Mac: {failure}"))
}

#[tauri::command]
pub fn speak(utterance: Utterance, channel: Channel<SpeechEvent>, service: State<'_, SpeechService>) {
    service.speak(
        utterance,
        Box::new(move |event| {
            if let Err(failure) = channel.send(event) {
                tracing::debug!(%failure, "The console stopped following the voice");
                return false;
            }
            true
        }),
    );
}

#[tauri::command]
pub fn silence(service: State<'_, SpeechService>) {
    service.silence();
}

#[tauri::command]
pub fn open_voice_settings(app: AppHandle) -> Result<(), String> {
    app.opener().open_url(VOICE_SETTINGS, None::<&str>).map_err(|failure| failure.to_string())
}

pub fn silence_page(window: &tauri::WebviewWindow) {
    window.state::<SpeechService>().silence();
}
