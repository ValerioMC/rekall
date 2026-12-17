use serde_json::json;

use super::*;

#[test]
fn accepts_all_three_explicit_mockup_actions() {
    for action in ["prepare", "publish", "stop"] {
        let json = json!({ "anchors": "task:VG-7", "action": action });
        assert!(PreviewArguments::deserialize(&json).is_ok());
    }
}

#[test]
fn refuses_missing_actions_upstreams_and_caller_paths() {
    for json in [
        json!({ "anchors": "task:VG-7" }),
        json!({ "anchors": "task:VG-7", "action": "start" }),
        json!({ "anchors": "task:VG-7", "action": "publish", "url": "http://localhost:5173" }),
        json!({ "anchors": "task:VG-7", "action": "publish", "path": "/tmp/index.html" }),
    ] {
        assert!(PreviewArguments::deserialize(&json).is_err());
    }
}
