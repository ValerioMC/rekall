import Testing
@testable import RekallSpeech

struct SentenceQueueTests {
    private struct Line: Identifiable, Equatable {
        let id: Int
    }

    private func queue(of ids: Int...) -> SentenceQueue<Line> {
        var queue = SentenceQueue<Line>()
        ids.forEach { queue.add(Line(id: $0)) }
        return queue
    }

    @Test func theVoiceHoldsOneSentenceAtATimeInTheOrderTheyArrived() {
        var queue = queue(of: 1, 2)

        #expect(queue.takeNext() == Line(id: 1))
        #expect(queue.takeNext() == nil)
        #expect(queue.end(1) == Line(id: 1))
        #expect(queue.takeNext() == Line(id: 2))
    }

    @Test func aSentenceEndsOnceWhenMacOSReportsItTwice() {
        var queue = queue(of: 1, 2)
        _ = queue.takeNext()

        #expect(queue.end(1) == Line(id: 1))
        _ = queue.takeNext()
        #expect(queue.end(1) == nil)
        #expect(queue.beingRead(2) == Line(id: 2))
    }

    @Test func silencingEndsTheSentenceBeingReadAndEveryOneWaiting() {
        var queue = queue(of: 1, 2, 3)
        _ = queue.takeNext()

        #expect(queue.silence() == [Line(id: 1), Line(id: 2), Line(id: 3)])
        #expect(queue.silence().isEmpty)
        #expect(queue.end(1) == nil)
        #expect(queue.takeNext() == nil)
    }

    @Test func silencingBeforeAnySentenceIsTakenEndsThemAll() {
        var queue = queue(of: 1, 2)

        #expect(queue.silence() == [Line(id: 1), Line(id: 2)])
        #expect(queue.takeNext() == nil)
    }

    @Test func aSilencedSentenceThatStartsLateIsNotBeingRead() {
        var queue = queue(of: 1)
        _ = queue.takeNext()
        _ = queue.silence()

        #expect(queue.beingRead(1) == nil)
    }

    @Test func aNewSentenceWaitsUntilTheSilencedOneHasLeftTheVoice() {
        var queue = queue(of: 1)
        _ = queue.takeNext()
        _ = queue.silence()
        queue.add(Line(id: 2))

        #expect(queue.takeNext() == nil)
        #expect(queue.end(1) == nil)
        #expect(queue.takeNext() == Line(id: 2))
    }
}
