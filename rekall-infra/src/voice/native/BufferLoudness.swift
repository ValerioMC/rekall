import AVFoundation

@available(macOS 27, *)
extension AVReadOnlyAudioPCMBuffer {
    var duration: Duration {
        .seconds(Double(frameLength) / format.sampleRate)
    }

    var loudness: Double {
        let loudestChannel = (0..<Int(format.channelCount)).map(power).max() ?? 0
        return 10 * log10(loudestChannel)
    }

    private func power(of channel: Int) -> Double {
        guard case .float(let samples) = channelData(channel), !samples.isEmpty else { return 0 }
        var energy: Float = 0
        for index in samples.indices {
            energy += samples[index] * samples[index]
        }
        return Double(energy) / Double(samples.count)
    }
}
