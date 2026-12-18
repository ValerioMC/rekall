import Foundation
import Speech

@available(macOS 27, *)
enum SpeechAssets {
    static func makeTranscriber(for identifier: String) async throws -> SpeechTranscriber {
        guard SpeechTranscriber.isAvailable else { throw VoiceError.unsupported }
        guard let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: identifier)),
              locale.identifier(.bcp47).caseInsensitiveCompare(identifier) == .orderedSame else {
            throw VoiceError.languageUnavailable(identifier)
        }
        return SpeechTranscriber(locale: locale, preset: .progressiveTranscription)
    }

    static func status(of transcriber: SpeechTranscriber) async throws -> AssetInventory.Status {
        let status = await AssetInventory.status(forModules: [transcriber])
        guard status != .unsupported else { throw VoiceError.unsupported }
        return status
    }

    static func install(for transcriber: SpeechTranscriber) async throws {
        if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
            try await request.downloadAndInstall()
        }
        guard try await status(of: transcriber) == .installed else {
            throw VoiceError.modelStillMissing
        }
    }
}
