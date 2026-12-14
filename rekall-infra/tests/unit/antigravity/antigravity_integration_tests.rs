use super::{parse_models, parse_usage};

#[test]
fn parses_models_after_clearing_spinner_carriage_returns() {
    let stdout = "\r⠋ Fetching available models...\r⠙ Fetching available models...\rgemini-4-neon-high             Gemini 4 Neon (High)\ngemini-pro-orchestrator-neon   Orchestrator (Neon)\nclaude-opus-5-5-high           Claude Opus 5.5 (High)\n";
    let models = parse_models(stdout);
    assert_eq!(models.len(), 3);
    assert_eq!(models[0].model, "gemini-4-neon-high");
    assert_eq!(models[0].display_name, "Gemini 4 Neon (High)");
    assert_eq!(models[1].model, "gemini-pro-orchestrator-neon");
    assert_eq!(models[1].display_name, "Orchestrator (Neon)");
    assert_eq!(models[2].model, "claude-opus-5-5-high");
    assert_eq!(models[2].display_name, "Claude Opus 5.5 (High)");
}

#[test]
fn parses_usage_buckets_and_converts_remaining_fraction_to_used_percent() {
    let payload = br#"{
        "status": "SUCCESS",
        "command": {
            "name": "usage",
            "data": {
                "groups": [
                    {
                        "name": "Gemini Models",
                        "buckets": [
                            {
                                "id": "gemini-5h",
                                "name": "Five Hour Limit Remaining",
                                "window": "5h",
                                "remaining_fraction": 0.85,
                                "reset_time": "2026-12-02T00:32:23Z"
                            },
                            {
                                "id": "gemini-weekly",
                                "name": "Weekly Limit Remaining",
                                "window": "weekly",
                                "remaining_fraction": 1.0,
                                "reset_time": "1970-01-01T00:00:00Z"
                            }
                        ]
                    }
                ]
            }
        }
    }"#;
    let buckets = parse_usage(payload).unwrap();
    assert_eq!(buckets.len(), 2);
    assert_eq!(buckets[0].id, "gemini-5h");
    assert!((buckets[0].used_percent - 15.0).abs() < 0.01);
    assert!(buckets[0].resets_at.is_some());
    assert_eq!(buckets[1].id, "gemini-weekly");
    assert!((buckets[1].used_percent - 0.0).abs() < 0.01);
    assert!(buckets[1].resets_at.is_none(), "epoch reset time means no scheduled reset");

    let serialized = serde_json::to_value(rekall_core::antigravity::AntigravityUsage::Ok {
        buckets,
        fetched_at: rekall_kernel::Instant::parse("2026-12-01T20:39:36Z").unwrap(),
        evidence: None,
    })
    .unwrap();
    assert_eq!(serialized["status"], "OK");
    assert_eq!(serialized["fetchedAt"], "2026-12-01T20:39:36Z");
    assert!(serialized.get("fetched_at").is_none());
    assert!(serialized["buckets"][0].get("usedPercent").is_some());
}

#[test]
fn a_missing_or_rounded_remaining_fraction_is_never_an_exhausted_bucket() {
    let payload = |fraction| format!(
        r#"{{"status":"SUCCESS","command":{{"data":{{"groups":[{{"name":"Gemini","buckets":[{{"id":"gemini-5h","name":"Five Hour Limit","window":"5h","remaining_fraction":{fraction}}}]}}]}}}}}}"#
    );
    assert!(parse_usage(payload("null").as_bytes()).is_none());
    assert!(parse_usage(payload("-0.5").as_bytes()).is_none());
    assert!(parse_usage(payload("1e-20").as_bytes()).unwrap()[0].used_percent < 100.0);
    assert_eq!(parse_usage(payload("0").as_bytes()).unwrap()[0].used_percent, 100.0);
}
