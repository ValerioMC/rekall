import AVFoundation

enum SystemVoices {
    static func offered(in language: String) -> [InstalledVoice] {
        InstalledVoice.offered(from: AVSpeechSynthesisVoice.speechVoices().map(installed), in: language)
    }

    static func voice(_ id: String?, in language: String) -> AVSpeechSynthesisVoice? {
        if let id, let chosen = AVSpeechSynthesisVoice(identifier: id) { return chosen }
        return offered(in: language).first.flatMap { AVSpeechSynthesisVoice(identifier: $0.id) }
    }

    private static func installed(_ voice: AVSpeechSynthesisVoice) -> InstalledVoice {
        InstalledVoice(
            id: voice.identifier,
            name: voice.name,
            language: voice.language,
            quality: voice.quality,
            isNovelty: isNovelty(voice)
        )
    }

    private static func isNovelty(_ voice: AVSpeechSynthesisVoice) -> Bool {
        guard #available(macOS 14, *) else { return false }
        return voice.voiceTraits.contains(.isNoveltyVoice)
    }
}
