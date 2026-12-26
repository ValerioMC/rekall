struct SentenceQueue<Sentence: Identifiable> {
    private enum Voice {
        case free
        case reading(Sentence)
        case stopping(Sentence.ID)
    }

    private var voice = Voice.free
    private var waiting: [Sentence] = []

    mutating func add(_ sentence: Sentence) {
        waiting.append(sentence)
    }

    mutating func takeNext() -> Sentence? {
        guard case .free = voice, !waiting.isEmpty else { return nil }
        let next = waiting.removeFirst()
        voice = .reading(next)
        return next
    }

    func beingRead(_ id: Sentence.ID) -> Sentence? {
        guard case .reading(let sentence) = voice, sentence.id == id else { return nil }
        return sentence
    }

    mutating func end(_ id: Sentence.ID) -> Sentence? {
        switch voice {
        case .reading(let sentence) where sentence.id == id:
            voice = .free
            return sentence
        case .stopping(id):
            voice = .free
            return nil
        default:
            return nil
        }
    }

    mutating func silence() -> [Sentence] {
        defer { waiting = [] }
        guard case .reading(let sentence) = voice else { return waiting }
        voice = .stopping(sentence.id)
        return [sentence] + waiting
    }
}
