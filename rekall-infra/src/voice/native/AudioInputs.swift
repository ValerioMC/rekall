import AVFoundation
import Speech

@available(macOS 27, *)
struct AudioInputs: AsyncSequence, Sendable {
    typealias Buffers = AsyncThrowingStream<AVReadOnlyAudioPCMBuffer, any Error>

    let buffers: Buffers
    let format: AVAudioFormat

    func makeAsyncIterator() -> Iterator {
        Iterator(buffers: buffers.makeAsyncIterator(), converter: AnalyzerInputConverter(analyzerFormat: format))
    }

    struct Iterator: AsyncIteratorProtocol {
        var buffers: Buffers.Iterator
        let converter: AnalyzerInputConverter
        private var pending: ArraySlice<AnalyzerInput> = []
        private var finished = false

        init(buffers: Buffers.Iterator, converter: AnalyzerInputConverter) {
            self.buffers = buffers
            self.converter = converter
        }

        mutating func next() async throws -> AnalyzerInput? {
            try await next(isolation: #isolation)
        }

        mutating func next(isolation actor: isolated (any Actor)?) async throws -> AnalyzerInput? {
            while pending.isEmpty && !finished {
                if let buffer = try await buffers.next(isolation: actor) {
                    let copy = AVAudioPCMBuffer(copying: buffer)
                    pending = try converter.convert(copy, at: nil)[...]
                } else {
                    pending = try converter.flush()[...]
                    finished = true
                }
            }
            return pending.popFirst()
        }
    }
}
