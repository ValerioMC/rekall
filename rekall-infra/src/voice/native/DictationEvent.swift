enum DictationEvent: UInt8 {
    case downloading, listening, provisional, final, finished, failed, speaking, quiet
}
