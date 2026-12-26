typealias NotifyRust = @convention(c) (UnsafeMutableRawPointer, UInt8, UnsafePointer<CChar>) -> Bool

struct RustCallback<Event: RawRepresentable<UInt8>>: @unchecked Sendable {
    let context: UnsafeMutableRawPointer
    let notify: NotifyRust

    @discardableResult
    func send(_ event: Event, _ text: String = "") -> Bool {
        text.withCString { notify(context, event.rawValue, $0) }
    }
}
