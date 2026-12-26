import Testing
@testable import RekallSpeech

private struct Heard: Equatable {
    let change: SoundGate.Change
    let after: Int
}

struct SoundGateTests {
    private static let buffer = 10
    private static let room = -60.0
    private static let voice = -30.0

    private var gate = SoundGate()

    private mutating func hear(_ loudness: Double, forMilliseconds length: Int) -> [Heard] {
        var heard: [Heard] = []
        for end in stride(from: Self.buffer, through: length, by: Self.buffer) {
            if let change = gate.hear(loudness, for: .milliseconds(Self.buffer)) {
                heard.append(Heard(change: change, after: end))
            }
        }
        return heard
    }

    @Test mutating func aSteadyNoiseIsQuiet() {
        #expect(hear(-40, forMilliseconds: 10_000).isEmpty)
    }

    @Test mutating func aVoiceOverTheNoiseIsSoundWithinATenthOfASecond() {
        _ = hear(-45, forMilliseconds: 1_000)
        #expect(hear(Self.voice, forMilliseconds: 1_000) == [Heard(change: .speaking, after: 80)])
    }

    @Test mutating func quietComesAQuarterOfASecondAfterTheLastSound() {
        _ = hear(Self.room, forMilliseconds: 1_000)
        _ = hear(Self.voice, forMilliseconds: 1_000)
        #expect(hear(Self.room, forMilliseconds: 1_000) == [Heard(change: .quiet, after: 250)])
    }

    @Test mutating func aShorterGapBetweenTwoWordsChangesNothing() {
        _ = hear(Self.room, forMilliseconds: 1_000)
        _ = hear(Self.voice, forMilliseconds: 400)
        #expect(hear(Self.room, forMilliseconds: 240).isEmpty)
        #expect(hear(Self.voice, forMilliseconds: 400).isEmpty)
        #expect(hear(Self.room, forMilliseconds: 240).isEmpty)
    }

    @Test mutating func aClickIsNotAVoice() {
        _ = hear(Self.room, forMilliseconds: 1_000)
        #expect(hear(-10, forMilliseconds: 70).isEmpty)
        #expect(hear(Self.room, forMilliseconds: 1_000).isEmpty)
    }

    @Test mutating func aFaintSoundInASilentRoomIsNotAVoice() {
        _ = hear(-80, forMilliseconds: 1_000)
        #expect(hear(-51, forMilliseconds: 1_000).isEmpty)
    }

    @Test mutating func aNoiseThatStaysBecomesTheRoomInAboutThreeSeconds() throws {
        _ = hear(Self.room, forMilliseconds: 1_000)
        let heard = hear(-45, forMilliseconds: 10_000)
        #expect(heard.map(\.change) == [.speaking, .quiet])
        #expect((3_000...3_500).contains(try #require(heard.last).after))
    }

    @Test mutating func aRoomThatGetsQuieterIsFollowedAtOnce() {
        _ = hear(-35, forMilliseconds: 1_000)
        #expect(hear(-40, forMilliseconds: 200).isEmpty)
        _ = hear(Self.room, forMilliseconds: 10)
        #expect(hear(-40, forMilliseconds: 200) == [Heard(change: .speaking, after: 80)])
    }

    @Test mutating func aMicrophoneThatStartsSilentLearnsTheRoomInAboutThreeSeconds() throws {
        _ = hear(-.infinity, forMilliseconds: 300)
        let heard = hear(-45, forMilliseconds: 10_000)
        #expect(heard.map(\.change) == [.speaking, .quiet])
        #expect((3_000...3_500).contains(try #require(heard.last).after))
    }

    @Test mutating func endingTheSoundTellsQuietOnceAndForgetsWhatWasPending() {
        _ = hear(Self.room, forMilliseconds: 1_000)
        _ = hear(Self.voice, forMilliseconds: 1_000)
        #expect(gate.endSound() == .quiet)
        #expect(gate.endSound() == nil)

        _ = hear(Self.voice, forMilliseconds: 70)
        #expect(gate.endSound() == nil)
        #expect(hear(Self.voice, forMilliseconds: 80) == [Heard(change: .speaking, after: 80)])
    }
}
