import CoreMedia

struct Transcript {
    private struct Segment {
        let text: String
        let range: CMTimeRange
    }

    private var lastFinal: CMTimeRange?
    private var tentative: [Segment] = []

    var provisionalText: String {
        tentative.reduce(into: "") { text, segment in
            let separator = text.last?.isWhitespace == false &&
                (segment.text.first?.isLetter == true || segment.text.first?.isNumber == true) ? " " : ""
            text += separator + segment.text
        }
    }

    mutating func receive(_ text: String, in range: CMTimeRange, isFinal: Bool) -> String? {
        if let lastFinal, lastFinal == range || lastFinal.end > range.start { return nil }
        tentative.removeAll { segment in
            segment.range.start == range.start ||
                (segment.range.start < range.end && range.start < segment.range.end)
        }
        if isFinal {
            lastFinal = range
            return text
        }
        if !text.isEmpty {
            tentative.append(Segment(text: text, range: range))
            tentative.sort { $0.range.start < $1.range.start }
        }
        return nil
    }
}
