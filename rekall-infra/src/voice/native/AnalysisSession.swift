import AVFoundation
import Speech

@available(macOS 27, *)
@MainActor
final class AnalysisSession {
    private let transcriber: SpeechTranscriber
    private let analyzer: SpeechAnalyzer
    private let sound: SoundMonitor
    private var microphone: Microphone?

    init(transcriber: SpeechTranscriber, sound: SoundMonitor) {
        self.transcriber = transcriber
        self.sound = sound
        analyzer = SpeechAnalyzer(modules: [transcriber])
    }

    func run(
        onStarted: @MainActor () -> Void,
        onSound: @escaping @MainActor (SoundGate.Change) -> Void,
        onResult: @escaping @MainActor (SpeechTranscriber.Result) -> Void
    ) async throws {
        do {
            guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
                throw VoiceError.audioFormatUnavailable
            }
            try await analyzer.prepareToAnalyze(in: format)
            try Task.checkCancellation()

            let microphone = Microphone(sound: sound)
            self.microphone = microphone
            try microphone.start()
            onStarted()
            try await Self.process(
                AudioInputs(buffers: microphone.buffers, format: format),
                using: analyzer,
                transcriber: transcriber,
                changes: sound.changes,
                onSound: onSound,
                onResult: onResult
            )
            stop()
        } catch {
            stop()
            await analyzer.cancelAndFinishNow()
            throw error
        }
    }

    func stop() {
        microphone?.stop()
        microphone = nil
    }

    nonisolated private static func process(
        _ inputs: AudioInputs,
        using analyzer: SpeechAnalyzer,
        transcriber: SpeechTranscriber,
        changes: AsyncStream<SoundGate.Change>,
        onSound: @escaping @MainActor (SoundGate.Change) -> Void,
        onResult: @escaping @MainActor (SpeechTranscriber.Result) -> Void
    ) async throws {
        try await withThrowingTaskGroup(of: Void.self) { group in
            group.addTask {
                try await finishAnalysis(of: inputs, using: analyzer)
            }
            group.addTask {
                for try await result in transcriber.results {
                    await onResult(result)
                }
            }
            group.addTask {
                for await change in changes {
                    await onSound(change)
                }
            }
            do {
                while try await group.next() != nil {}
            } catch {
                group.cancelAll()
                await analyzer.cancelAndFinishNow()
                throw error
            }
        }
    }

    nonisolated private static func finishAnalysis(
        of inputs: AudioInputs,
        using analyzer: SpeechAnalyzer
    ) async throws {
        if let end = try await analyzer.analyzeSequence(inputs) {
            try await analyzer.finalizeAndFinish(through: end)
        } else {
            await analyzer.cancelAndFinishNow()
        }
    }
}
