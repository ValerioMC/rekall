//! The one window: hidden until it fades in at its splash size, with navigation outside the local
//! instance and every new-window request (a `target="_blank"` link) sent to the browser, and
//! downloads saved to the Downloads folder.

use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::Arc;

use tauri::webview::{DownloadEvent, NewWindowResponse};
#[cfg(target_os = "macos")]
use tauri::{LogicalPosition, TitleBarStyle};
use tauri::{AppHandle, LogicalSize, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use tracing::{error, warn};

use crate::bridges;
use crate::download_tracker::DownloadTracker;
use crate::shell::{is_server, Shell};
use crate::splash::replay_splash;

pub(crate) fn build_window(handle: &AppHandle) -> tauri::Result<WebviewWindow> {
    let opener = handle.clone();
    let new_window_opener = handle.clone();
    let downloads = handle.clone();
    let tracker = DownloadTracker::default();
    let splash = splash_window_size(handle);
    let builder = WebviewWindowBuilder::new(handle, "main", WebviewUrl::App("index.html".into()))
        .title("Rekall")
        .inner_size(splash.width, splash.height)
        .center()
        // Hidden until it can fade in at its splash size.
        .visible(false)
        .theme(Some(tauri::Theme::Dark))
        .background_color(tauri::window::Color(8, 9, 12, 255))
        .shadow(false)
        .initialization_script(bridges::bridge_script())
        // Tauri would otherwise take a dropped file before the page sees it, and an editor takes
        // dropped pictures.
        .disable_drag_drop_handler()
        // Anything not served by the local instance belongs in the browser, not in a window with
        // no address bar and no way back.
        .on_navigation(move |url| {
            if is_local(url) {
                return true;
            }
            open_in_browser(&opener, url);
            false
        })
        // A link that asks for a window of its own would otherwise be dropped without a word: the
        // webview opens no second window, so the click does nothing.
        .on_new_window(move |url, _| {
            open_in_browser(&new_window_opener, &url);
            NewWindowResponse::Deny
        })
        // A download is a plain link (a backup's zip): saved to Downloads under a name not yet taken,
        // and shown in the file manager once it is there.
        .on_download(move |_, event| {
            match event {
                DownloadEvent::Requested { url, destination } => {
                    let name = destination
                        .file_name()
                        .map(|n| n.to_string_lossy().into_owned())
                        .unwrap_or_else(|| "download".into());
                    let folder = dirs::download_dir().unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join("Downloads"));
                    *destination = unused_path(&folder, &name);
                    tracker.started(url.as_str(), destination);
                }
                DownloadEvent::Finished { url, path, success } => {
                    let saved = tracker.finished(url.as_str(), path);
                    match (success, saved) {
                        (true, Some(path)) => {
                            if let Err(error) = downloads.opener().reveal_item_in_dir(&path) {
                                error!(%error, path = %path.display(), "Could not show the download in the file manager");
                            }
                        }
                        (true, None) => error!(%url, "Download finished with no known destination"),
                        (false, _) => error!(%url, "Download failed"),
                    }
                }
                _ => {}
            }
            true
        })
        .on_page_load(|window, payload| {
            #[cfg(target_os = "macos")]
            if payload.event() == tauri::webview::PageLoadEvent::Started {
                crate::voice::cancel(&window);
                crate::voice::silence_page(&window);
            }
            if payload.event() != tauri::webview::PageLoadEvent::Finished {
                return;
            }
            if is_server(payload.url()) {
                window.state::<Arc<Shell>>().console_loaded.store(true, Ordering::SeqCst);
            } else {
                replay_splash(&window);
            }
        });
    // macOS keeps its own close/minimize/maximize buttons, floated over the console's header: the
    // overlay title bar draws no bar and no title, and the header (`AppHeaderChrome.vue`) leaves
    // room for the buttons. Windows has no native frame at all: the console draws its buttons in
    // the header (`WindowsWindowControls.vue`), wired to `close_window`/`minimize_window`/
    // `toggle_maximize_window`. Either way the window stays resizable, the header is the drag
    // region (`data-tauri-drag-region="deep"`) and double-clicking it maximizes, from Tauri's own handling.
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(LogicalPosition::new(16.0, 22.0));
    #[cfg(windows)]
    let builder = builder.decorations(false);
    let window = builder.build()?;
    #[cfg(target_os = "macos")]
    if let Err(error) = bridges::allow_native_fullscreen(&window) {
        error!(%error, "Could not enable native full screen");
    }
    let visible = window.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(error) = bridges::show_fading_in(&visible).await {
            error!(%error, "Could not fade the window in");
            if let Err(failed) = visible.show() {
                error!(%failed, "Could not show the window");
            }
        }
    });
    Ok(window)
}

/// The splash card for the monitor the cursor-less launch lands on (the primary one), or a
/// sensible default when no monitor answers.
fn splash_window_size(handle: &AppHandle) -> LogicalSize<f64> {
    match handle.primary_monitor() {
        Ok(Some(monitor)) => bridges::splash_size(monitor.work_area().size.width, monitor.scale_factor()),
        _ => LogicalSize::new(768.0, 429.0),
    }
}

fn open_in_browser(handle: &AppHandle, url: &Url) {
    if let Err(failed) = handle.opener().open_url(url.as_str(), None::<&str>) {
        warn!(%failed, %url, "Could not open the link in the browser");
    }
}

fn is_local(url: &Url) -> bool {
    matches!(url.scheme(), "tauri" | "asset" | "about" | "data")
        || matches!(url.host_str(), Some("127.0.0.1" | "localhost" | "tauri.localhost"))
}

fn unused_path(folder: &std::path::Path, name: &str) -> PathBuf {
    let candidate = folder.join(name);
    if !candidate.exists() {
        return candidate;
    }
    let path = std::path::Path::new(name);
    let stem = path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let extension = path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    (1..=999)
        .map(|index| folder.join(format!("{stem}-{index}{extension}")))
        .find(|next| !next.exists())
        .unwrap_or_else(|| folder.join(format!("{stem}-{}{extension}", uuid::Uuid::new_v4())))
}
