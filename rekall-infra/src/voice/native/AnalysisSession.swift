import AVFoundation
import Speech

@available(macOS 27, *)
@MainActor
final class AnalysisSession {
    private let transcriber: SpeechTranscriber
    private let analyzer: SpeechAnalyzer
    private var microphone: Microphone?

    init(transcriber: SpeechTranscriber) {
        self.transcriber = transcriber
        analyzer = SpeechAnalyzer(modules: [transcriber])
    }

    func run(
        onStarted: @MainActor () -> Void,
        onResult: @escaping @MainActor (SpeechTranscriber.Result) -> Void
    ) async throws {
        do {
            guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
                throw VoiceError.audioFormatUnavailable
            }
            try await analyzer.prepareToAnalyze(in: format)
            try Task.checkCancellation()

            let microphone = Microphone()
            self.microphone = microphone
            try microphone.start()
            onStarted()
            try await Self.process(
                AudioInputs(buffers: microphone.buffers, format: format),
                using: analyzer,
                transcriber: transcriber,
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
