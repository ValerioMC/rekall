(function () {
  var tauri = window.__TAURI_INTERNALS__;
  var desktop = window.rekallDesktop;
  if (!tauri || !desktop) return;

  desktop.startVoice = function (language, onEvent) {
    var next = 0;
    var messages = new Map();
    var callbackId = tauri.transformCallback(function (payload) {
      messages.set(payload.index, payload);
      while (messages.has(next)) {
        var current = messages.get(next);
        messages.delete(next++);
        if (current.end) {
          tauri.unregisterCallback(callbackId);
          return;
        }
        onEvent(current.message);
      }
    });
    return tauri.invoke('start_voice', { language: language, channel: '__CHANNEL__:' + callbackId })
      .catch(function (failure) {
        tauri.unregisterCallback(callbackId);
        throw new Error(typeof failure === 'string' ? failure : String(failure));
      });
  };

  desktop.stopVoice = function () {
    return tauri.invoke('stop_voice');
  };
})();
