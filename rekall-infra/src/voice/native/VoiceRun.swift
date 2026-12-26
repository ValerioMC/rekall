import Foundation
import Speech

@available(macOS 27, *)
@MainActor
final class VoiceRun {
    private let events: RustCallback<DictationEvent>
    private let sound = SoundMonitor()
    private var transcript = Transcript()
    private var analysis: AnalysisSession?
    private var task: Task<Void, Never>?
    private var listening = false

    init(events: RustCallback<DictationEvent>) {
        self.events = events
    }

    func start(locale: String, onEnd: @escaping @MainActor () -> Void) {
        task = Task {
            do {
                try await analyze(locale: locale)
                onEnd()
                events.send(.finished)
            } catch {
                onEnd()
                if Task.isCancelled || error is CancellationError {
                    events.send(.finished)
                } else {
                    events.send(.failed, error.localizedDescription)
                }
            }
        }
    }

    func stop(finalize: Bool) {
        if !finalize || !listening {
            task?.cancel()
        }
        analysis?.stop()
    }

    func rest(_ resting: Bool) {
        sound.rest(resting)
    }

    private func analyze(locale: String) async throws {
        try Task.checkCancellation()
        let transcriber = try await SpeechAssets.makeTranscriber(for: locale)
        if try await SpeechAssets.status(of: transcriber) != .installed {
            try publish(.downloading)
            try await SpeechAssets.install(for: transcriber)
        }
        try Task.checkCancellation()
        try await Microphone.requestAccess()
        try Task.checkCancellation()
        let session = AnalysisSession(transcriber: transcriber, sound: sound)
        analysis = session
        try await session.run(
            onStarted: { self.beginListening() },
            onSound: { self.tell($0) },
            onResult: { self.receive($0) }
        )
    }

    private func beginListening() {
        listening = true
        if !events.send(.listening) { stop(finalize: false) }
    }

    private func tell(_ change: SoundGate.Change) {
        let event = switch change {
        case .speaking: DictationEvent.speaking
        case .quiet: DictationEvent.quiet
        }
        if !events.send(event) { stop(finalize: false) }
    }

    private func receive(_ result: SpeechTranscriber.Result) {
        guard task?.isCancelled == false else { return }
        let text = String(result.text.characters)
        if let final = transcript.receive(text, in: result.range, isFinal: result.isFinal),
           !events.send(.final, final) {
            stop(finalize: false)
            return
        }
        if !events.send(.provisional, transcript.provisionalText) { stop(finalize: false) }
    }

    private func publish(_ event: DictationEvent) throws {
        guard events.send(event) else { throw CancellationError() }
    }
}
