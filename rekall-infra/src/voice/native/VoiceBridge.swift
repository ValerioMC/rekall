import Foundation
import Speech

@available(macOS 27, *)
@MainActor
private var activeRun: VoiceRun?

@_cdecl("rekall_voice_available")
func rekallVoiceAvailable() -> Bool {
    guard #available(macOS 27, *) else { return false }
    return SpeechTranscriber.isAvailable
}

@_cdecl("rekall_voice_start")
func rekallVoiceStart(
    locale: UnsafePointer<CChar>,
    context: UnsafeMutableRawPointer,
    notify: NotifyRust
) {
    let identifier = String(cString: locale)
    let events = RustCallback<DictationEvent>(context: context, notify: notify)
    DispatchQueue.main.async {
        guard #available(macOS 27, *), rekallVoiceAvailable() else {
            events.send(.failed, VoiceError.unsupported.localizedDescription)
            return
        }
        guard activeRun == nil else {
            events.send(.failed, "Dictation is already running.")
            return
        }
        let run = VoiceRun(events: events)
        activeRun = run
        run.start(locale: identifier) { activeRun = nil }
    }
}

@_cdecl("rekall_voice_stop")
func rekallVoiceStop(finalize: Bool) {
    DispatchQueue.main.async {
        if #available(macOS 27, *) {
            activeRun?.stop(finalize: finalize)
        }
    }
}

@_cdecl("rekall_voice_rest")
func rekallVoiceRest(resting: Bool) {
    DispatchQueue.main.async {
        if #available(macOS 27, *) {
            activeRun?.rest(resting)
        }
    }
}
