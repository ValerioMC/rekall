import AVFoundation
import Testing
@testable import RekallSpeech

struct InstalledVoiceTests {
    private func voice(
        _ name: String,
        id: String? = nil,
        language: String = "en-US",
        quality: AVSpeechSynthesisVoiceQuality = .default,
        isNovelty: Bool = false
    ) -> InstalledVoice {
        InstalledVoice(
            id: id ?? "com.apple.voice.\(language).\(name)", name: name, language: language, quality: quality, isNovelty: isNovelty
        )
    }

    private func names(_ installed: [InstalledVoice], in language: String = "en-US") -> [String] {
        InstalledVoice.offered(from: installed, in: language).map(\.nameWithoutQuality)
    }

    @Test func onlyTheExactLocaleIsOffered() {
        let installed = [voice("Alice", language: "it-IT"), voice("Samantha"), voice("Daniel", language: "en-GB")]

        #expect(names(installed) == ["Samantha"])
        #expect(names(installed, in: "it-IT") == ["Alice"])
    }

    @Test func noveltyAndRoboticVoicesAreLeftOut() {
        let installed = [
            voice("Bubbles", isNovelty: true),
            voice("Eddy", id: "com.apple.eloquence.en-US.Eddy"),
            voice("Fred", id: "com.apple.speech.synthesis.voice.Fred"),
            voice("Samantha")
        ]

        #expect(names(installed) == ["Samantha"])
    }

    @Test func theBestQualityComesFirstAndThenTheName() {
        let installed = [
            voice("Samantha"),
            voice("Nathan (Enhanced)", quality: .enhanced),
            voice("Zoe (Premium)", quality: .premium),
            voice("Evan (Enhanced)", quality: .enhanced),
            voice("Ava (Premium)", quality: .premium)
        ]

        #expect(names(installed) == ["Ava", "Zoe", "Evan", "Nathan", "Samantha"])
    }

    @Test func theNameLosesItsQualityInAnyLanguageOfTheMac() {
        #expect(voice("Federica (Premium)", quality: .premium).nameWithoutQuality == "Federica")
        #expect(voice("Alice (migliorata)", quality: .enhanced).nameWithoutQuality == "Alice")
        #expect(voice("Anna (casa)").nameWithoutQuality == "Anna (casa)")
    }
}
