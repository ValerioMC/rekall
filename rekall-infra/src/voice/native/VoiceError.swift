import Foundation

enum VoiceError: LocalizedError, Equatable {
    case unsupported
    case languageUnavailable(String)
    case modelStillMissing
    case microphoneDenied
    case microphoneUnavailable
    case microphoneChanged
    case inputOverrun
    case audioFormatUnavailable

    var errorDescription: String? {
        switch self {
        case .unsupported:
            "Apple dictation is unavailable on this Mac."
        case .languageUnavailable(let locale):
            "Apple dictation does not support \(locale) on this Mac."
        case .modelStillMissing:
            "The Apple speech model is still missing. Start dictation again to retry."
        case .microphoneDenied:
            "Allow Rekall to use the microphone in System Settings → Privacy & Security → Microphone."
        case .microphoneUnavailable:
            "No microphone input is available. Check the input device and try again."
        case .microphoneChanged:
            "The audio input changed during dictation. Start a new session."
        case .inputOverrun:
            "Dictation could not keep up with the microphone. Start a new session."
        case .audioFormatUnavailable:
            "The microphone audio could not be converted for Apple dictation."
        }
    }
}
