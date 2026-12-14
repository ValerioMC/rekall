use super::*;
use rekall_core::claude::{Limit, Severity};
use rekall_core::antigravity::{AntigravityUsageBucket, AntigravityUsageEvidence};
use rekall_core::codex::{CodexUsageEvidence, CodexUsageWindow};

fn now() -> Instant {
    Instant::parse("2026-09-23T10:00:00Z").unwrap()
}

fn session_reset() -> Instant {
    now().plus_seconds(2 * 3600)
}

fn week_reset() -> Instant {
    now().plus_seconds(3 * 24 * 3600)
}

fn limit(key: &str, percent: f64, resets_at: Option<Instant>) -> Limit {
    Limit { key: key.into(), label: key.into(), percent, severity: Severity::Normal, resets_at }
}

fn reading(limits: Vec<Limit>) -> ClaudeUsageView {
    ClaudeUsageView::ok(limits, now())
}

#[test]
fn under_the_ceiling_on_every_window_that_counts_goes_on() {
    let usage = reading(vec![limit("session", 40.0, Some(session_reset())), limit("weekly_all", 70.0, Some(week_reset()))]);
    assert!(check_claude(&usage, 80, None, now()).clear);
}

#[test]
fn the_session_window_at_the_ceiling_holds_until_it_resets_plus_the_grace() {
    let usage = reading(vec![limit("session", 80.0, Some(session_reset())), limit("weekly_all", 20.0, Some(week_reset()))]);
    let verdict = check_claude(&usage, 80, None, now());
    assert!(!verdict.clear);
    assert_eq!(verdict.resume_at, Some(session_reset().plus(RESET_GRACE)));
    let reason = verdict.reason.unwrap();
    assert!(reason.contains("session") && reason.contains("80%"));
}

#[test]
fn with_two_windows_over_the_queue_waits_for_the_later_reset() {
    let usage = reading(vec![limit("session", 95.0, Some(session_reset())), limit("weekly_all", 90.0, Some(week_reset()))]);
    assert_eq!(check_claude(&usage, 85, None, now()).resume_at, Some(week_reset().plus(RESET_GRACE)));
}

#[test]
fn a_models_weekly_window_counts_only_when_the_queue_runs_that_model() {
    let usage = reading(vec![limit("session", 10.0, Some(session_reset())), limit("weekly_opus", 99.0, Some(week_reset()))]);
    assert!(check_claude(&usage, 90, None, now()).clear);
    assert!(check_claude(&usage, 90, Some("sonnet"), now()).clear);
    assert!(!check_claude(&usage, 90, Some("opus"), now()).clear);
}

#[test]
fn a_versioned_or_long_context_model_counts_against_its_familys_weekly_window() {
    let usage = reading(vec![limit("session", 10.0, Some(session_reset())), limit("weekly_opus", 99.0, Some(week_reset()))]);
    for model in ["opus[1m]", "claude-opus-4-8", "claude-opus-4-8[1m]", "us.anthropic.claude-Opus-v1:0"] {
        assert!(!check_claude(&usage, 90, Some(model), now()).clear, "{model}");
    }
    assert!(check_claude(&usage, 90, Some("claude-sonnet-5"), now()).clear);
}

#[test]
fn an_unreadable_reading_holds_a_queue_that_has_a_ceiling() {
    let verdict = check_claude(&ClaudeUsageView::unavailable(), 80, None, now());
    assert!(!verdict.clear);
    assert_eq!(verdict.resume_at, Some(now().plus(UNREADABLE_RECHECK)));
}

#[test]
fn a_window_over_the_ceiling_with_no_reset_time_is_looked_at_again_later() {
    let usage = reading(vec![limit("session", 90.0, None)]);
    assert_eq!(check_claude(&usage, 80, None, now()).resume_at, Some(now().plus(NO_RESET_RECHECK)));
}

#[test]
fn a_reset_already_in_the_past_still_waits_out_the_grace() {
    let usage = reading(vec![limit("session", 90.0, Some(now().plus_seconds(-600)))]);
    assert_eq!(check_claude(&usage, 80, None, now()).resume_at, Some(now().plus(RESET_GRACE)));
}

fn codex_window(used_percent: f64, resets_at: Instant) -> CodexUsageWindow {
    CodexUsageWindow { used_percent, resets_at: Some(resets_at.epoch_millis() / 1000), window_duration_mins: None }
}

#[test]
fn codex_counts_both_windows_and_waits_for_the_latest_reset() {
    let primary = codex_window(96.0, session_reset());
    let secondary = codex_window(80.0, week_reset());
    let usage = CodexUsage::Ok { primary: Some(primary), secondary: Some(secondary), evidence: Default::default() };

    let verdict = check_codex(usage, 80, now());
    assert_eq!(verdict.resume_at, Some(week_reset().plus(RESET_GRACE)));
    assert_eq!(verdict.reason.as_deref(), Some("Codex primary window is at 96%, at or over the 80% ceiling."));
}

#[test]
fn a_codex_reading_without_windows_has_the_unavailable_recheck() {
    for reading in [CodexUsage::Unavailable, CodexUsage::Ok { primary: None, secondary: None, evidence: Default::default() }] {
        let verdict = check_codex(reading, 80, now());
        assert_eq!(verdict.resume_at, Some(now().plus(UNREADABLE_RECHECK)));
        assert_eq!(verdict.reason.as_deref(), Some("Codex usage can't be read, so the 80% ceiling can't be checked."));
    }
}

#[test]
fn claude_requires_a_fresh_hard_limit_on_an_applicable_window() {
    let mut usage = reading(vec![limit("weekly_opus", 100.0, Some(week_reset()))]);
    usage.included_usage_is_hard_limit = true;
    assert!(matches!(assess_claude(&usage, Threshold::HardQuota, Some("opus"), now()), Assessment::Limit(_)));
    assert!(matches!(assess_claude(&usage, Threshold::HardQuota, Some("sonnet"), now()), Assessment::Unavailable));
    assert!(matches!(assess_claude(&usage, Threshold::HardQuota, Some("opus"), now().plus_seconds(61)), Assessment::Unavailable));
    let held = usage.held_until(now().plus_minutes(5));
    assert!(matches!(assess_claude(&held, Threshold::HardQuota, Some("opus"), now()), Assessment::Unavailable));
    usage.included_usage_is_hard_limit = false;
    assert!(matches!(assess_claude(&usage, Threshold::HardQuota, Some("opus"), now()), Assessment::Unavailable));
    assert!(matches!(assess_claude(&usage, Threshold::Ceiling(80), Some("opus"), now()), Assessment::Limit(_)));
    usage.included_usage_is_hard_limit = true;
    usage.limits[0].percent = 99.999;
    assert!(matches!(assess_claude(&usage, Threshold::HardQuota, Some("opus"), now()), Assessment::Headroom));
}

#[test]
fn an_unresolved_claude_account_default_does_not_clear_a_potentially_blocked_family() {
    let usage = reading(vec![limit("session", 20.0, Some(session_reset())), limit("weekly_opus", 100.0, Some(week_reset()))]);
    assert!(matches!(assess_claude(&usage, Threshold::Ceiling(80), None, now()), Assessment::Unavailable));
    assert!(matches!(assess_claude(&usage, Threshold::Ceiling(80), Some("sonnet"), now()), Assessment::Headroom));
}

#[test]
fn codex_requires_more_than_a_whole_number_percent_to_confirm_hard_exhaustion() {
    let primary = Some(codex_window(100.0, session_reset()));
    let mut evidence = CodexUsageEvidence {
        fetched_at: Some(now()),
        account: CodexUsageBucket { primary: primary.clone(), ..Default::default() },
        ..Default::default()
    };
    let sample = |evidence| CodexUsage::Ok { primary: primary.clone(), secondary: None, evidence: Box::new(evidence) };
    assert!(matches!(assess_codex(&sample(evidence.clone()), Threshold::HardQuota, None, now()), Assessment::Unavailable));
    evidence.account.rate_limit_reached_type = Some(CodexLimitReached::RateLimitReached);
    assert!(matches!(assess_codex(&sample(evidence.clone()), Threshold::HardQuota, None, now()), Assessment::Limit(_)));
    evidence.account.credits = serde_json::from_value::<CodexUsageBucket>(
        serde_json::json!({"credits":{"hasCredits":true,"unlimited":false}}),
    ).unwrap().credits;
    assert!(matches!(assess_codex(&sample(evidence), Threshold::HardQuota, None, now()), Assessment::Unavailable));
}

#[test]
fn codex_ignores_a_limit_for_an_unrelated_model_bucket() {
    let primary = Some(codex_window(20.0, session_reset()));
    let evidence = CodexUsageEvidence {
        fetched_at: Some(now()),
        account: CodexUsageBucket { primary: primary.clone(), ..Default::default() },
        model_buckets: [("quota-model".into(), CodexUsageBucket {
            limit_id: Some("quota-model".into()),
            normal_model_slug: Some("gpt-special".into()),
            primary: Some(codex_window(100.0, session_reset())),
            rate_limit_reached_type: Some(CodexLimitReached::RateLimitReached),
            ..Default::default()
        })].into_iter().collect(),
        ..Default::default()
    };
    let usage = CodexUsage::Ok { primary, secondary: None, evidence: Box::new(evidence) };
    assert!(matches!(assess_codex(&usage, Threshold::HardQuota, Some("gpt-standard"), now()), Assessment::Headroom));
    assert!(matches!(assess_codex(&usage, Threshold::HardQuota, Some("gpt-special"), now()), Assessment::Limit(_)));
    assert!(matches!(assess_codex(&usage, Threshold::HardQuota, None, now()), Assessment::Unavailable));
}

#[test]
fn antigravity_uses_the_account_default_only_when_its_model_group_is_applicable() {
    let buckets = vec![AntigravityUsageBucket {
        id: "3p-5h".into(),
        group: "Claude and GPT".into(),
        name: "Five Hour Limit Remaining".into(),
        window: "5h".into(),
        used_percent: 100.0,
        resets_at: Some(session_reset()),
    }];
    let usage = AntigravityUsage::Ok {
        buckets,
        fetched_at: now(),
        evidence: Some(AntigravityUsageEvidence { default_model: Some("Claude Opus 5.5".into()), included_usage_is_hard_limit: true }),
    };
    assert!(matches!(assess_antigravity(&usage, Threshold::HardQuota, None, now()), Assessment::Limit(_)));
    assert!(matches!(assess_antigravity(&usage, Threshold::HardQuota, Some("gemini-4-neon"), now()), Assessment::Unavailable));
    assert!(matches!(assess_antigravity(&usage, Threshold::HardQuota, Some("gemini-pro-orchestrator"), now()), Assessment::Unavailable));
    assert!(matches!(assess_antigravity(&usage, Threshold::HardQuota, None, now().plus_seconds(61)), Assessment::Unavailable));
}
