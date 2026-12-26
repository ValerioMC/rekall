(function () {
  var desktop = window.rekallDesktop;
  if (!window.__TAURI_INTERNALS__ || !desktop) return;

  desktop.startVoice = function (language, onEvent) {
    return callNativeWithEvents('start_voice', { language: language }, onEvent);
  };

  desktop.restVoice = function (resting) {
    return callNative('rest_voice', { resting: resting });
  };

  desktop.stopVoice = function () {
    return callNative('stop_voice');
  };
})();
