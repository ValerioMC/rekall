import AVFoundation

typealias ReceiveVoice = @convention(c) (UnsafeMutableRawPointer, UnsafePointer<CChar>, UnsafePointer<CChar>, UInt8) -> Void

private let requestsInOrder = DispatchQueue(label: "dev.rekall.speech.requests")

@MainActor
private var speaker: Speaker?

@_cdecl("rekall_speech_voices")
func rekallSpeechVoices(language: UnsafePointer<CChar>, context: UnsafeMutableRawPointer, receive: ReceiveVoice) {
    for voice in SystemVoices.offered(in: String(cString: language)) {
        receive(context, voice.id, voice.nameWithoutQuality, UInt8(voice.quality.rawValue))
    }
}

@_cdecl("rekall_speech_speak")
func rekallSpeechSpeak(
    text: UnsafePointer<CChar>,
    language: UnsafePointer<CChar>,
    voice: UnsafePointer<CChar>?,
    rate: Float,
    context: UnsafeMutableRawPointer,
    notify: NotifyRust
) {
    let text = String(cString: text)
    let language = String(cString: language)
    let chosen = voice.map { String(cString: $0) }
    let events = RustCallback<SpeechEvent>(context: context, notify: notify)
    requestsInOrder.async {
        guard let voice = SystemVoices.voice(chosen, in: language) else {
            events.send(
                .failed,
                "This Mac has no voice for \(language). Download one in System Settings → Accessibility → Read & Speak."
            )
            return
        }
        DispatchQueue.main.async {
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = voice
            utterance.rate = rate
            sharedSpeaker().speak(Sentence(utterance: utterance, events: events))
        }
    }
}

@_cdecl("rekall_speech_silence")
func rekallSpeechSilence() {
    requestsInOrder.async {
        DispatchQueue.main.async { speaker?.silence() }
    }
}

@MainActor
private func sharedSpeaker() -> Speaker {
    if let speaker { return speaker }
    let created = Speaker()
    speaker = created
    return created
}
