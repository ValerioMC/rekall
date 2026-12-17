use std::path::Path;

/// The hardened runtime refuses the microphone, without a prompt, to a bundle lacking this entitlement.
#[test]
fn macos_bundle_is_signed_with_the_microphone_entitlement() {
    let desktop = Path::new(env!("CARGO_MANIFEST_DIR"));
    let config: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).expect("tauri.conf.json is valid JSON");
    let entitlements = config["bundle"]["macOS"]["entitlements"].as_str().expect("the macOS bundle names an entitlements file");

    let granted = std::fs::read_to_string(desktop.join(entitlements)).expect("the entitlements file exists");

    assert!(granted.contains("<key>com.apple.security.device.audio-input</key>\n  <true/>"));
}
