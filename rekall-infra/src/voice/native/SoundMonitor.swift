import AVFoundation
import os

@available(macOS 27, *)
final class SoundMonitor: Sendable {
    private struct State {
        var gate = SoundGate()
        var isResting = false
    }

    let changes: AsyncStream<SoundGate.Change>
    private let report: AsyncStream<SoundGate.Change>.Continuation
    private let state = OSAllocatedUnfairLock(initialState: State())

    init() {
        (changes, report) = AsyncStream.makeStream()
    }

    func listens(to buffer: AVReadOnlyAudioPCMBuffer) -> Bool {
        let loudness = buffer.loudness
        let duration = buffer.duration
        return state.withLock { state in
            guard !state.isResting else { return false }
            tell(state.gate.hear(loudness, for: duration))
            return true
        }
    }

    func rest(_ resting: Bool) {
        state.withLock { state in
            state.isResting = resting
            if resting { tell(state.gate.endSound()) }
        }
    }

    func finish() {
        report.finish()
    }

    private func tell(_ change: SoundGate.Change?) {
        if let change { report.yield(change) }
    }
}
