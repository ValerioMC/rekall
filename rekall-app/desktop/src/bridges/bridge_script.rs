/// The JavaScript half, installed before the page runs. It merges rather than assigns, as the
/// three Swift bridges did, and turns a rejected invoke into an `Error` the console can read.
const BRIDGE: &str = r#"
(function () {
  if (!window.__TAURI_INTERNALS__) return;
  var call = function (command, args) {
    return window.__TAURI_INTERNALS__.invoke(command, args).catch(function (failure) {
      throw new Error(typeof failure === 'string' ? failure : (failure && failure.message) || String(failure));
    });
  };
  window.rekallDesktop = Object.assign(window.rekallDesktop || {}, {
    pickFolder: function (currentPath) {
      return call('pick_folder', { path: typeof currentPath === 'string' ? currentPath : '' });
    },
    openInClaudeCode: function (launch) {
      return call('open_in_claude_code', { launch: {
        directory: String((launch && launch.directory) || ''),
        anchors: String((launch && launch.anchors) || ''),
        skipPermissions: Boolean(launch && launch.skipPermissions),
        provider: (launch && launch.provider) || 'CLAUDE',
        taskId: (launch && launch.taskId) || null,
        model: (launch && launch.model) || null,
        effort: (launch && launch.effort) || null
      } });
    },
    notify: function (notice) {
      return call('notify', { notice: {
        title: String((notice && notice.title) || ''),
        body: String((notice && notice.body) || '')
      } });
    },
    openExternalLink: function (url) {
      return call('open_external_link', { url: String(url || '') });
    },
    closeWindow: function () {
      return call('close_window', {});
    },
    minimizeWindow: function () {
      return call('minimize_window', {});
    },
    toggleMaximizeWindow: function () {
      return call('toggle_maximize_window', {});
    },
    platform: '__PLATFORM__',
    installsUpdates: __INSTALLS_UPDATES__,
    installUpdate: function () {
      return call('install_update', {});
    },
    answerLeave: function (confirmed) {
      return call('answer_leave', { answer: typeof confirmed === 'boolean' ? confirmed : null });
    }
  });
})();
"#;

/// The platform the console lays its header out for: `macos`, `windows` or `linux`.
pub const PLATFORM: &str = if cfg!(target_os = "macos") {
    "macos"
} else if cfg!(windows) {
    "windows"
} else {
    "linux"
};

/// The script with what only the build knows: installing from the app is a macOS feature.
pub fn bridge_script() -> String {
    let script = BRIDGE
        .replace("__INSTALLS_UPDATES__", if cfg!(target_os = "macos") { "true" } else { "false" })
        .replace("__PLATFORM__", PLATFORM);
    #[cfg(target_os = "macos")]
    if rekall_app::voice::apple_voice().available() {
        return script + include_str!("../voice/voice_bridge.js");
    }
    script
}
