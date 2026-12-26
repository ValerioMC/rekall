import AVFoundation
import Testing
@testable import RekallSpeech

private final class SilentSynthesizer: AVSpeechSynthesizer {
    var handedOver: [AVSpeechUtterance] = []
    var stops = 0

    override func speak(_ utterance: AVSpeechUtterance) {
        handedOver.append(utterance)
    }

    override func stopSpeaking(at boundary: AVSpeechBoundary) -> Bool {
        stops += 1
        return true
    }
}

private final class Listener {
    var heard: [SpeechEvent] = []
    var stillListening = true
}

@MainActor
struct SpeakerTests {
    private let synthesizer = SilentSynthesizer()
    private let speaker: Speaker

    init() {
        speaker = Speaker(synthesizer: synthesizer, stopDeadline: .milliseconds(50))
    }

    private func say(_ text: String, to listener: Listener = Listener()) -> Listener {
        let events = RustCallback<SpeechEvent>(context: Unmanaged.passRetained(listener).toOpaque()) { context, code, _ in
            let owned = Unmanaged<Listener>.fromOpaque(context)
            let event = SpeechEvent(rawValue: code)!
            let listener = event == .started ? owned.takeUnretainedValue() : owned.takeRetainedValue()
            listener.heard.append(event)
            return listener.stillListening
        }
        speaker.speak(Sentence(utterance: AVSpeechUtterance(string: text), events: events))
        return listener
    }

    private func settle() async {
        await withCheckedContinuation { continuation in
            DispatchQueue.main.async { continuation.resume() }
        }
    }

    private var texts: [String] { synthesizer.handedOver.map(\.speechString) }

    @Test func theNextSentenceIsHandedOverWhenTheOneBeforeItEnds() async {
        let first = say("One.")
        let second = say("Two.")
        #expect(texts == ["One."])

        speaker.speechSynthesizer(synthesizer, didStart: synthesizer.handedOver[0])
        speaker.speechSynthesizer(synthesizer, didFinish: synthesizer.handedOver[0])
        await settle()

        #expect(first.heard == [.started, .finished])
        #expect(second.heard.isEmpty)
        #expect(texts == ["One.", "Two."])
    }

    @Test func aSentenceMacOSCancelsFailsOnceAndTheNextOneIsRead() async {
        let first = say("One.")
        _ = say("Two.")

        speaker.speechSynthesizer(synthesizer, didCancel: synthesizer.handedOver[0])
        speaker.speechSynthesizer(synthesizer, didFinish: synthesizer.handedOver[0])
        await settle()

        #expect(first.heard == [.failed])
        #expect(texts == ["One.", "Two."])
    }

    @Test func silencingTellsEverySentenceOnceWhateverMacOSReportsLater() async {
        let first = say("One.")
        let second = say("Two.")

        speaker.silence()
        speaker.speechSynthesizer(synthesizer, didCancel: synthesizer.handedOver[0])
        speaker.speechSynthesizer(synthesizer, didFinish: synthesizer.handedOver[0])
        await settle()

        #expect(first.heard == [.silenced])
        #expect(second.heard == [.silenced])
        #expect(texts == ["One."])
    }

    @Test func aSilencedSentenceThatStartsAnywayIsStoppedAgain() async {
        let first = say("One.")
        speaker.silence()

        speaker.speechSynthesizer(synthesizer, didStart: synthesizer.handedOver[0])
        await settle()

        #expect(synthesizer.stops == 2)
        #expect(first.heard == [.silenced])
    }

    @Test func aSentenceSpokenAfterASilenceWaitsForTheOldOneToLeave() async {
        _ = say("One.")
        speaker.silence()
        let next = say("Two.")
        #expect(texts == ["One."])

        speaker.speechSynthesizer(synthesizer, didCancel: synthesizer.handedOver[0])
        await settle()

        #expect(texts == ["One.", "Two."])
        #expect(next.heard.isEmpty)
    }

    @Test func aSilencedSentenceMacOSNeverReportsDoesNotHoldTheVoice() async throws {
        let first = say("One.")
        speaker.silence()
        _ = say("Two.")

        try await Task.sleep(for: .milliseconds(150))

        #expect(texts == ["One.", "Two."])
        #expect(first.heard == [.silenced])
    }

    @Test func aPageThatStoppedListeningSilencesTheVoice() async {
        let first = Listener()
        first.stillListening = false
        _ = say("One.", to: first)
        let second = say("Two.")

        speaker.speechSynthesizer(synthesizer, didStart: synthesizer.handedOver[0])
        await settle()

        #expect(first.heard == [.started, .silenced])
        #expect(second.heard == [.silenced])
        #expect(synthesizer.stops == 1)
    }
}
