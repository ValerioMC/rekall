import AVFoundation

@MainActor
final class Speaker: NSObject {
    private let synthesizer: AVSpeechSynthesizer
    private let stopDeadline: Duration
    private var queue = SentenceQueue<Sentence>()

    init(synthesizer: AVSpeechSynthesizer = AVSpeechSynthesizer(), stopDeadline: Duration = .seconds(1)) {
        self.synthesizer = synthesizer
        self.stopDeadline = stopDeadline
        super.init()
        synthesizer.delegate = self
    }

    func speak(_ sentence: Sentence) {
        queue.add(sentence)
        readNext()
    }

    func silence() {
        let silenced = queue.silence()
        synthesizer.stopSpeaking(at: .immediate)
        silenced.forEach { $0.events.send(.silenced) }
        if let first = silenced.first { freeTheVoiceAfterDeadline(from: first) }
    }

    private func readNext() {
        guard let next = queue.takeNext() else { return }
        synthesizer.speak(next.utterance)
    }

    private func began(_ id: Sentence.ID) {
        guard let sentence = queue.beingRead(id) else {
            synthesizer.stopSpeaking(at: .immediate)
            return
        }
        if !sentence.events.send(.started) { silence() }
    }

    private func ended(_ id: Sentence.ID, as event: SpeechEvent, _ text: String = "") {
        queue.end(id)?.events.send(event, text)
        readNext()
    }

    private func freeTheVoiceAfterDeadline(from sentence: Sentence) {
        Task {
            try? await Task.sleep(for: stopDeadline)
            ended(sentence.id, as: .silenced)
        }
    }
}

extension Speaker: AVSpeechSynthesizerDelegate {
    nonisolated func speechSynthesizer(_: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        report(utterance) { $0.began($1) }
    }

    nonisolated func speechSynthesizer(_: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        report(utterance) { $0.ended($1, as: .finished) }
    }

    nonisolated func speechSynthesizer(_: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        report(utterance) { $0.ended($1, as: .failed, "macOS stopped the voice before the sentence ended.") }
    }

    nonisolated private func report(
        _ utterance: AVSpeechUtterance,
        to handle: @escaping @MainActor @Sendable (Speaker, Sentence.ID) -> Void
    ) {
        nonisolated(unsafe) let keptUntilHandled = utterance
        DispatchQueue.main.async { handle(self, ObjectIdentifier(keptUntilHandled)) }
    }
}
