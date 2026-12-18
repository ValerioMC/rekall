typealias NotifyVoice = @convention(c) (UnsafeMutableRawPointer, UInt8, UnsafePointer<CChar>) -> Bool

/// The context is owned by Rust until the callback receives its terminal event.
struct VoiceCallback: @unchecked Sendable {
    enum Event: UInt8 {
        case downloading, listening, provisional, final, finished, failed
    }

    let context: UnsafeMutableRawPointer
    let notify: NotifyVoice

    @discardableResult
    func send(_ event: Event, _ text: String = "") -> Bool {
        text.withCString { notify(context, event.rawValue, $0) }
    }
}
