use rekall_app::voice::{VoiceEvent, VoiceLanguage, VoiceService, apple_voice};
use tauri::{Manager, State, ipc::Channel};

pub fn manage(app: &tauri::App) {
    app.manage(apple_voice());
}

#[tauri::command]
pub fn start_voice(
    language: VoiceLanguage,
    channel: Channel<VoiceEvent>,
    service: State<'_, VoiceService>,
) {
    service.start(
        language,
        Box::new(move |event| {
            if let Err(failure) = channel.send(event) {
                tracing::debug!(%failure, "The console stopped receiving dictation");
                return false;
            }
            true
        }),
    );
}

#[tauri::command]
pub fn rest_voice(resting: bool, service: State<'_, VoiceService>) {
    service.rest(resting);
}

#[tauri::command]
pub fn stop_voice(service: State<'_, VoiceService>) {
    service.stop();
}

pub fn cancel(window: &tauri::WebviewWindow) {
    window.state::<VoiceService>().cancel();
}
