import AVFoundation
import Foundation

@available(macOS 27, *)
@MainActor
final class Microphone {
    private let engine = AVAudioEngine()
    private let sound: SoundMonitor
    private let continuation: AudioInputs.Buffers.Continuation
    private var tapInstalled = false
    private var configurationObserver: (any NSObjectProtocol)?
    let buffers: AudioInputs.Buffers

    init(sound: SoundMonitor) {
        self.sound = sound
        (buffers, continuation) = AudioInputs.Buffers.makeStream(bufferingPolicy: .bufferingOldest(64))
    }

    static func requestAccess() async throws {
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized:
            return
        case .notDetermined:
            guard await AVCaptureDevice.requestAccess(for: .audio) else {
                throw VoiceError.microphoneDenied
            }
        case .denied, .restricted:
            throw VoiceError.microphoneDenied
        @unknown default:
            throw VoiceError.microphoneDenied
        }
    }

    func start() throws {
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.channelCount > 0, format.sampleRate > 0,
              input.inputFormat(forBus: 0).sampleRate > 0 else {
            throw VoiceError.microphoneUnavailable
        }

        try input.installAudioTap(onBus: 0, bufferSize: 2_048, format: nil, tapProvider: Self.tap(sound, continuation))
        tapInstalled = true
        configurationObserver = Self.watchConfiguration(of: engine, continuation: continuation)
        engine.prepare()
        try engine.start()
    }

    func stop() {
        if let configurationObserver {
            NotificationCenter.default.removeObserver(configurationObserver)
            self.configurationObserver = nil
        }
        if tapInstalled {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
            tapInstalled = false
        }
        continuation.finish()
        sound.finish()
    }

    nonisolated static func tap(
        _ sound: SoundMonitor,
        _ continuation: AudioInputs.Buffers.Continuation
    ) -> @Sendable (AVReadOnlyAudioPCMBuffer, AVAudioTime) -> Void {
        { buffer, _ in
            guard sound.listens(to: buffer) else { return }
            if case .dropped = continuation.yield(buffer) {
                continuation.finish(throwing: VoiceError.inputOverrun)
            }
        }
    }

    nonisolated private static func watchConfiguration(
        of engine: AVAudioEngine,
        continuation: AudioInputs.Buffers.Continuation
    ) -> any NSObjectProtocol {
        NotificationCenter.default.addObserver(
            forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil
        ) { _ in
            continuation.finish(throwing: VoiceError.microphoneChanged)
        }
    }
}
