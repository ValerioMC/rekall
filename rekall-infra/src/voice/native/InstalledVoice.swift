import AVFoundation

struct InstalledVoice: Equatable {
    private static let roboticFamilies = ["com.apple.eloquence.", "com.apple.speech.synthesis.voice."]

    let id: String
    let name: String
    let language: String
    let quality: AVSpeechSynthesisVoiceQuality
    var isNovelty = false

    var nameWithoutQuality: String {
        guard quality != .default else { return name }
        return name.replacing(/\s*\([^()]*\)$/, with: "")
    }

    private var soundsNatural: Bool {
        !isNovelty && !Self.roboticFamilies.contains { id.hasPrefix($0) }
    }

    static func offered(from installed: [InstalledVoice], in language: String) -> [InstalledVoice] {
        installed
            .filter { $0.language == language && $0.soundsNatural }
            .sorted { $0.comesBefore($1) }
    }

    private func comesBefore(_ other: InstalledVoice) -> Bool {
        guard quality == other.quality else { return quality.rawValue > other.quality.rawValue }
        return nameWithoutQuality.localizedStandardCompare(other.nameWithoutQuality) == .orderedAscending
    }
}
