import AVFoundation

struct Sentence: Identifiable {
    let utterance: AVSpeechUtterance
    let events: RustCallback<SpeechEvent>

    var id: ObjectIdentifier { ObjectIdentifier(utterance) }
}
