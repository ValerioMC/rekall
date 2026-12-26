import AVFoundation
import Testing
@testable import RekallSpeech

struct SoundMonitorTests {
    private static let room: Float = 0.001
    private static let voice: Float = 0.1

    private let sound = SoundMonitor()

    private func tone(_ amplitudes: Float...) throws -> AVReadOnlyAudioPCMBuffer {
        let channels = AVAudioChannelCount(amplitudes.count)
        let format = try #require(AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: channels))
        let buffer = try #require(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 4_800))
        buffer.frameLength = 4_800
        let samples = try #require(buffer.floatChannelData)
        for (channel, amplitude) in amplitudes.enumerated() {
            for frame in 0..<4_800 {
                samples[channel][frame] = amplitude * sin(2 * .pi * 440 * Float(frame) / 48_000)
            }
        }
        return AVReadOnlyAudioPCMBuffer(copying: buffer)
    }

    private func hear(_ amplitude: Float, tenths: Int) throws -> [Bool] {
        let buffer = try tone(amplitude)
        return (0..<tenths).map { _ in sound.listens(to: buffer) }
    }

    private func allChanges() async -> [SoundGate.Change] {
        sound.finish()
        return await sound.changes.reduce(into: []) { $0.append($1) }
    }

    @Test func loudnessIsMeasuredAgainstFullScale() throws {
        #expect(abs(try tone(1).loudness - -3.01) < 0.01)
        #expect(abs(try tone(0.1).loudness - -23.01) < 0.01)
        #expect(try tone(0).loudness == -.infinity)
        #expect(try tone(1).duration == .milliseconds(100))
    }

    @Test func aMicrophoneOnTheSecondChannelIsHeard() throws {
        #expect(abs(try tone(0, 1).loudness - -3.01) < 0.01)
    }

    @Test func aVoiceIsToldFromTheRoom() async throws {
        _ = try hear(Self.room, tenths: 10)
        _ = try hear(Self.voice, tenths: 10)
        _ = try hear(Self.room, tenths: 10)
        #expect(await allChanges() == [.speaking, .quiet])
    }

    @Test func restingWhileSomeoneSpeaksTellsQuietOnceAndDropsTheSound() async throws {
        _ = try hear(Self.room, tenths: 10)
        #expect(try hear(Self.voice, tenths: 2) == [true, true])
        sound.rest(true)
        sound.rest(true)
        #expect(try hear(Self.voice, tenths: 5).allSatisfy { !$0 })
        #expect(await allChanges() == [.speaking, .quiet])
    }

    @Test func theRoomIsStillKnownAfterARest() async throws {
        _ = try hear(Self.room, tenths: 10)
        sound.rest(true)
        _ = try hear(Self.voice, tenths: 50)
        sound.rest(false)
        #expect(try hear(Self.voice, tenths: 1) == [true])
        #expect(await allChanges() == [.speaking])
    }

    @Test func aRestAskedBeforeTheMicrophoneStartsHoldsFromTheFirstSound() async throws {
        sound.rest(true)
        #expect(try hear(Self.voice, tenths: 3) == [false, false, false])
        #expect(await allChanges().isEmpty)
    }

    @Test func onlyWhatIsHeardReachesTheRecogniser() async throws {
        let (buffers, continuation) = AudioInputs.Buffers.makeStream()
        let tap = Microphone.tap(sound, continuation)
        let now = AVAudioTime(sampleTime: 0, atRate: 48_000)

        tap(try tone(0.1), now)
        sound.rest(true)
        tap(try tone(0.2), now)
        sound.rest(false)
        tap(try tone(0.3), now)
        continuation.finish()

        var levels: [Int] = []
        for try await buffer in buffers {
            levels.append(Int(buffer.loudness.rounded()))
        }
        #expect(levels == [-23, -13])
    }
}
