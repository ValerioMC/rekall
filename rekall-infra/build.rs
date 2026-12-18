use std::env;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

fn main() {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos")
        || env::var_os("CARGO_FEATURE_APPLE_DICTATION").is_none()
    {
        return;
    }
    build_apple_dictation();
}

fn build_apple_dictation() {
    let source = Path::new("src/voice/native");
    let output = PathBuf::from(env::var_os("OUT_DIR").expect("Cargo provides a build directory"));
    let architecture = match env::var("CARGO_CFG_TARGET_ARCH").as_deref() {
        Ok("aarch64") => "arm64",
        Ok("x86_64") => "x86_64",
        _ => panic!("Unsupported architecture for the macOS SDK"),
    };
    println!("cargo:rerun-if-changed={}", source.display());
    println!("cargo:rerun-if-env-changed=DEVELOPER_DIR");
    println!("cargo:rerun-if-env-changed=SDKROOT");

    let sdk = xcrun_path("--show-sdk-path", None);
    let compiler = xcrun_path("--find", Some("swiftc"));
    let toolchain = compiler
        .parent()
        .expect("swiftc is in the toolchain bin directory")
        .join("../lib/swift/macosx");
    let mut swift = Command::new("xcrun");
    swift
        .args(["--sdk", "macosx", "swiftc", "-sdk"])
        .arg(&sdk)
        .arg("-target")
        .arg(format!("{architecture}-apple-macosx13.0"))
        .args([
            "-swift-version",
            "6",
            "-O",
            "-emit-library",
            "-static",
            "-module-name",
            "RekallSpeech",
        ])
        .arg("-module-cache-path")
        .arg(output.join("swift-cache"))
        .arg("-o")
        .arg(output.join("librekall_speech.a"))
        .args(swift_sources(source));
    let compiled = swift
        .status()
        .expect("Launch the Apple Swift compiler with xcrun");
    assert!(
        compiled.success(),
        "Building dictation requires the macOS 27 SDK (Xcode 27 or newer)"
    );

    for path in [output, sdk.join("usr/lib/swift"), toolchain] {
        println!("cargo:rustc-link-search=native={}", path.display());
    }
    println!("cargo:rustc-link-lib=static=rekall_speech");
}

fn xcrun_path(flag: &str, value: Option<&str>) -> PathBuf {
    let Output {
        status,
        stdout,
        stderr,
    } = Command::new("xcrun")
        .args(["--sdk", "macosx", flag])
        .args(value)
        .output()
        .expect("Use xcrun to locate the macOS SDK and the Swift compiler");
    assert!(
        status.success(),
        "xcrun {flag}: {}",
        String::from_utf8_lossy(&stderr)
    );
    PathBuf::from(
        String::from_utf8(stdout)
            .expect("xcrun prints paths in UTF-8")
            .trim(),
    )
}

fn swift_sources(source: &Path) -> Vec<PathBuf> {
    let mut sources: Vec<_> = source
        .read_dir()
        .expect("The Apple dictation sources exist")
        .map(|file| file.expect("Read an Apple dictation source entry").path())
        .filter(|file| file.extension().is_some_and(|ext| ext == "swift"))
        .collect();
    sources.sort();
    sources
}
