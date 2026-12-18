import AVFoundation
import CoreMedia
import Speech
import Testing
@testable import RekallSpeech

struct AudioInputsTests {
    @Test func stoppedBeforeFirstBufferProducesNoAnalyzerInput() async throws {
        let format = try #require(AVAudioFormat(standardFormatWithSampleRate: 16_000, channels: 1))
        let (buffers, continuation) = AudioInputs.Buffers.makeStream()
        continuation.finish()

        var iterator = AudioInputs(buffers: buffers, format: format).makeAsyncIterator()
        let input = try await iterator.next()
        #expect(input == nil)
    }

    @Test func stoppingDrainsQueuedAudioAndFlushesTheSampleRateConverter() async throws {
        let source = try #require(AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 1))
        let target = try #require(AVAudioFormat(
            commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true
        ))
        let silence = try makeSilence(format: source, frames: 4_800)
        let (buffers, continuation) = AudioInputs.Buffers.makeStream()
        continuation.yield(silence)
        continuation.yield(silence)
        continuation.finish()

        var total = CMTime.zero
        for try await input in AudioInputs(buffers: buffers, format: target) {
            #expect(input.bufferFormat == target)
            total = total + input.bufferDuration
        }

        #expect(abs(total.seconds - 0.2) <= 1 / target.sampleRate)
    }

    @Test func inputFailureReachesTheAnalyzerSequence() async throws {
        let format = try #require(AVAudioFormat(standardFormatWithSampleRate: 16_000, channels: 1))
        let (buffers, continuation) = AudioInputs.Buffers.makeStream()
        continuation.finish(throwing: VoiceError.microphoneChanged)

        await #expect(throws: VoiceError.microphoneChanged) {
            var iterator = AudioInputs(buffers: buffers, format: format).makeAsyncIterator()
            _ = try await iterator.next()
        }
    }

    private func makeSilence(format: AVAudioFormat, frames: AVAudioFrameCount) throws -> AVReadOnlyAudioPCMBuffer {
        let buffer = try #require(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames))
        buffer.frameLength = frames
        let channels = try #require(buffer.floatChannelData)
        for channel in 0..<Int(format.channelCount) {
            channels[channel].initialize(repeating: 0, count: Int(frames))
        }
        return AVReadOnlyAudioPCMBuffer(copying: buffer)
    }
}
