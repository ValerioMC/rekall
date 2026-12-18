// swift-tools-version: 6.4
import PackageDescription

let package = Package(
    name: "RekallSpeech",
    platforms: [.macOS("27.0")],
    targets: [
        .target(name: "RekallSpeech", path: "src/voice/native"),
        .testTarget(name: "RekallSpeechTests", dependencies: ["RekallSpeech"], path: "tests/unit/voice/native")
    ]
)
