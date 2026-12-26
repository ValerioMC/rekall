function callNative(command, args) {
  return window.__TAURI_INTERNALS__.invoke(command, args).catch(function (failure) {
    throw new Error(typeof failure === 'string' ? failure : String(failure));
  });
}

function callNativeWithEvents(command, args, onEvent) {
  var tauri = window.__TAURI_INTERNALS__;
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
  return callNative(command, Object.assign({ channel: '__CHANNEL__:' + callbackId }, args))
    .catch(function (failure) {
      tauri.unregisterCallback(callbackId);
      throw failure;
    });
}
