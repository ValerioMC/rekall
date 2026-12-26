(function () {
  var desktop = window.rekallDesktop;
  if (!window.__TAURI_INTERNALS__ || !desktop) return;

  desktop.speechVoices = function (language) {
    return callNative('speech_voices', { language: language });
  };

  desktop.speak = function (utterance, onEvent) {
    return callNativeWithEvents('speak', { utterance: utterance }, onEvent);
  };

  desktop.silence = function () {
    return callNative('silence');
  };

  desktop.openVoiceSettings = function () {
    return callNative('open_voice_settings');
  };
})();
