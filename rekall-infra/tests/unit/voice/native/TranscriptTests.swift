import CoreMedia
import Testing
@testable import RekallSpeech

struct TranscriptTests {
    @Test func revisionsReplaceThePreviousPreviewUntilTheFinalResult() {
        var transcript = Transcript()
        #expect(transcript.receive("I scream", in: range(0, 2), isFinal: false) == nil)
        #expect(transcript.receive("Ice cream", in: range(0, 3), isFinal: false) == nil)
        #expect(transcript.provisionalText == "Ice cream")

        #expect(transcript.receive("Ice cream.", in: range(0, 3), isFinal: true) == "Ice cream.")
        #expect(transcript.provisionalText.isEmpty)
    }

    @Test func confirmingTheFirstPhrasePreservesTheFollowingPreview() {
        var transcript = Transcript()
        _ = transcript.receive("Prima", in: range(0, 2), isFinal: false)
        _ = transcript.receive("Seconda", in: range(2, 4), isFinal: false)

        #expect(transcript.receive("Prima.", in: range(0, 2), isFinal: true) == "Prima.")
        #expect(transcript.provisionalText == "Seconda")
        #expect(transcript.receive("Seconda.", in: range(2, 4), isFinal: true) == "Seconda.")
    }

    @Test func confirmedAudioCannotReappearInThePreviewOrBeCommittedAgain() {
        var transcript = Transcript()
        #expect(transcript.receive("Confirmed.", in: range(0, 2), isFinal: true) == "Confirmed.")
        #expect(transcript.receive("Confirmed.", in: range(0, 2), isFinal: true) == nil)
        #expect(transcript.receive("Confirmed", in: range(0, 2), isFinal: false) == nil)
        #expect(transcript.provisionalText.isEmpty)
    }

    private func range(_ start: Int64, _ end: Int64) -> CMTimeRange {
        CMTimeRange(start: CMTime(value: start, timescale: 1), end: CMTime(value: end, timescale: 1))
    }
}
