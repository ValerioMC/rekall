use rekall_kernel::{Id, Instant};
use serde_json::json;

use super::*;

#[test]
fn parses_start_and_stop_actions() {
    let start_val = json!({ "anchors": "task:VG-7", "url": "http://localhost:5173" });
    assert_eq!(parse_action(&Arguments::of(Some(&start_val))).unwrap(), PreviewAction::Start { url: "http://localhost:5173".into() });

    let stop_val = json!({ "anchors": "task:VG-7", "action": "stop" });
    assert_eq!(parse_action(&Arguments::of(Some(&stop_val))).unwrap(), PreviewAction::Stop);
}

#[test]
fn refuses_start_without_url_or_unknown_action() {
    let missing_url = json!({ "anchors": "task:VG-7" });
    let err = parse_action(&Arguments::of(Some(&missing_url))).unwrap_err();
    assert!(format!("{err:?}").contains("url"), "{err:?}");

    let bad_action = json!({ "anchors": "task:VG-7", "action": "restart" });
    let err = parse_action(&Arguments::of(Some(&bad_action))).unwrap_err();
    assert!(format!("{err:?}").contains("Unknown preview action"), "{err:?}");
}

#[test]
fn formats_start_and_stop_reports() {
    let session = PreviewSession {
        id: Id::random(),
        task_id: Id::random(),
        project_id: Id::random(),
        task_code: "VG-7".into(),
        target_url: "http://localhost:5173".into(),
        proxy_url: "http://127.0.0.1:49152".into(),
        started_at: Instant::now(),
        comments_sent: 0,
    };
    let started = started_report(&session);
    assert!(started.contains("task:VG-7") && started.contains("http://127.0.0.1:49152"), "{started}");
    assert!(stopped_report("VG-7", Some(&session)).contains("Live preview stopped"));
    assert!(stopped_report("VG-7", None).contains("No live preview was running"));
}
