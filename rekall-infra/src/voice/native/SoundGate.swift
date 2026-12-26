struct SoundGate {
    enum Change {
        case speaking, quiet
    }

    private static let floorRisePerSecond = 3.0
    private static let quietestSound = -50.0
    private static let soundAboveFloor = 10.0
    private static let soundConfirmedAfter = Duration.milliseconds(80)
    private static let quietAboveFloor = 6.0
    private static let quietConfirmedAfter = Duration.milliseconds(250)

    private static let lowestFloor = quietestSound - soundAboveFloor

    private var floor = Double.infinity
    private var isSpeaking = false
    private var changingFor = Duration.zero

    mutating func hear(_ loudness: Double, for length: Duration) -> Change? {
        followTheRoom(loudness, for: length)
        changingFor = soundsLikeAChange(loudness) ? changingFor + length : .zero
        guard changingFor >= (isSpeaking ? Self.quietConfirmedAfter : Self.soundConfirmedAfter) else { return nil }
        return change()
    }

    mutating func endSound() -> Change? {
        guard isSpeaking else {
            changingFor = .zero
            return nil
        }
        return change()
    }

    private mutating func followTheRoom(_ loudness: Double, for length: Duration) {
        let risen = floor + Self.floorRisePerSecond * (length / .seconds(1))
        floor = max(Self.lowestFloor, min(loudness, risen))
    }

    private func soundsLikeAChange(_ loudness: Double) -> Bool {
        if isSpeaking { return loudness < floor + Self.quietAboveFloor }
        return loudness > Self.quietestSound && loudness >= floor + Self.soundAboveFloor
    }

    private mutating func change() -> Change {
        isSpeaking.toggle()
        changingFor = .zero
        return isSpeaking ? .speaking : .quiet
    }
}
