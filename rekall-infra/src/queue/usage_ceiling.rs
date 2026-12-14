//! Decides whether the run queue may start something new, from a usage reading and the ceiling.
//!
//! A window at or over the ceiling holds the queue until the latest reset, plus a minute.
//! Without a reset time it checks again after fifteen minutes, and without a reading after five.

use chrono::TimeDelta;
use rekall_core::antigravity::{AntigravityUsage, AntigravityUsageBucket};
use rekall_core::claude::{ClaudeUsageView, SessionProvider, UsageStatus};
use rekall_core::codex::{CodexLimitReached, CodexUsage, CodexUsageBucket, CodexUsageEvidence, CodexUsageWindow};
use rekall_kernel::Instant;

pub const RESET_GRACE: TimeDelta = TimeDelta::minutes(1);
pub const NO_RESET_RECHECK: TimeDelta = TimeDelta::minutes(15);
pub const UNREADABLE_RECHECK: TimeDelta = TimeDelta::minutes(5);

const ALWAYS: [&str; 2] = ["session", "weekly_all"];
const MAX_SAMPLE_AGE: TimeDelta = TimeDelta::seconds(60);

#[derive(Debug)]
pub(super) enum Assessment {
    Limit(Verdict),
    Headroom,
    Unavailable,
    CliMissing,
}

#[derive(Clone, Copy)]
pub(super) enum Threshold {
    Ceiling(i32),
    HardQuota,
}

impl Threshold {
    pub(super) fn percent(self) -> i32 {
        match self {
            Self::Ceiling(percent) => percent,
            Self::HardQuota => 100,
        }
    }
}

/// `clear` lets the queue go on; otherwise it holds until `resume_at`, for `reason`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Verdict {
    pub clear: bool,
    pub resume_at: Option<Instant>,
    pub reason: Option<String>,
}

impl Verdict {
    pub fn go() -> Self {
        Self { clear: true, resume_at: None, reason: None }
    }

    pub fn hold(resume_at: Instant, reason: String) -> Self {
        Self { clear: false, resume_at: Some(resume_at), reason: Some(reason) }
    }
}

pub(super) fn check_claude(usage: &ClaudeUsageView, ceiling: i32, model: Option<&str>, now: Instant) -> Verdict {
    if usage.status != UsageStatus::Ok || usage.limits.is_empty() {
        return unreadable("Claude", ceiling, now);
    }
    check_windows(claude_windows(usage, model), Threshold::Ceiling(ceiling), now)
}

fn claude_windows<'a>(usage: &'a ClaudeUsageView, model: Option<&'a str>) -> impl Iterator<Item = Window<'a>> {
    usage
        .limits
        .iter()
        .filter(move |limit| counts(&limit.key, model))
        .map(|limit| Window { label: &limit.label, percent: limit.percent, resets_at: limit.resets_at })
}

/// A missing CLI goes through the launcher's failure path so the item records the setup reason.
pub(super) fn check_codex(usage: CodexUsage, ceiling: i32, now: Instant) -> Verdict {
    let (primary, secondary) = match usage {
        CodexUsage::Ok { primary, secondary, .. } if primary.is_some() || secondary.is_some() => (primary, secondary),
        CodexUsage::CliMissing => return Verdict::go(),
        _ => return unreadable(SessionProvider::Codex.label(), ceiling, now),
    };
    check_windows(codex_windows(primary.as_ref(), secondary.as_ref()), Threshold::Ceiling(ceiling), now)
}

fn codex_windows<'a>(
    primary: Option<&'a CodexUsageWindow>,
    secondary: Option<&'a CodexUsageWindow>,
) -> impl Iterator<Item = Window<'static>> + use<'a> {
    [("Codex primary window", primary), ("Codex secondary window", secondary)]
        .into_iter()
        .filter_map(|(label, window)| window.map(|window| Window {
            label,
            percent: window.used_percent,
            resets_at: window.resets_at.and_then(Instant::from_epoch_seconds),
        }))
}

/// A missing CLI goes through the launcher's failure path so the item records the setup reason.
pub(super) fn check_antigravity(
    usage: AntigravityUsage,
    ceiling: i32,
    model: Option<&str>,
    now: Instant,
) -> Verdict {
    let buckets = match usage {
        AntigravityUsage::Ok { buckets, .. } if !buckets.is_empty() => buckets,
        AntigravityUsage::CliMissing => return Verdict::go(),
        _ => return unreadable(SessionProvider::Antigravity.label(), ceiling, now),
    };
    let partner = model.is_some_and(|name| {
        let lower = name.to_ascii_lowercase();
        lower.starts_with("claude") || lower.starts_with("gpt")
    });
    let matching: Vec<_> = buckets
        .iter()
        .filter(|bucket| {
            let is_partner = bucket.id.starts_with("3p-");
            if model.is_some() { is_partner == partner } else { !is_partner }
        })
        .collect();
    let active = if matching.is_empty() { buckets.iter().collect::<Vec<_>>() } else { matching };
    let labels = antigravity_labels(&active);
    check_windows(antigravity_windows(&active, &labels), Threshold::Ceiling(ceiling), now)
}

fn antigravity_labels(buckets: &[&AntigravityUsageBucket]) -> Vec<String> {
    buckets.iter().map(|bucket| format!("Antigravity {} ({})", bucket.group, bucket.window)).collect()
}

fn antigravity_windows<'a>(
    buckets: &'a [&AntigravityUsageBucket],
    labels: &'a [String],
) -> impl Iterator<Item = Window<'a>> {
    buckets.iter().zip(labels).map(|(bucket, label)| Window {
        label,
        percent: bucket.used_percent,
        resets_at: bucket.resets_at,
    })
}

pub(super) fn assess_claude(usage: &ClaudeUsageView, threshold: Threshold, model: Option<&str>, now: Instant) -> Assessment {
    if usage.status != UsageStatus::Ok || !usage.verified || usage.retry_at.is_some() || !fresh(usage.fetched_at, now) {
        return Assessment::Unavailable;
    }
    let account = assess_windows(claude_windows(usage, model), threshold, usage.included_usage_is_hard_limit, now);
    if model.is_none() && matches!(account, Assessment::Headroom) && usage.limits.iter().any(|limit| {
        !ALWAYS.contains(&limit.key.as_str())
            && (!limit.percent.is_finite() || !(0.0..f64::from(threshold.percent())).contains(&limit.percent)
                || limit.resets_at.is_some_and(|at| !at.is_after(&now)))
    }) {
        return Assessment::Unavailable;
    }
    account
}

pub(super) fn assess_codex(usage: &CodexUsage, threshold: Threshold, model: Option<&str>, now: Instant) -> Assessment {
    let evidence = match usage {
        CodexUsage::Ok { evidence, .. } if evidence.fetched_at.is_some_and(|at| fresh(at, now)) => evidence,
        CodexUsage::CliMissing => return Assessment::CliMissing,
        _ => return Assessment::Unavailable,
    };
    let Some(bucket) = codex_bucket(evidence, model) else { return Assessment::Unavailable };
    if bucket.limit_id.as_deref().is_some_and(|id| id != "codex" && !model.is_some_and(|model| {
        id == model || bucket.normal_model_slug.as_deref() == Some(model)
    })) {
        return Assessment::Unavailable;
    }
    let assessed = assess_codex_bucket(bucket, evidence.ordinary_usage_allowed, threshold, now);
    if model.is_none() && matches!(assessed, Assessment::Headroom) && evidence.model_buckets.iter().any(|(id, bucket)| {
        id != "codex" && !matches!(assess_codex_bucket(bucket, None, threshold, now), Assessment::Headroom)
    }) {
        return Assessment::Unavailable;
    }
    assessed
}

fn assess_codex_bucket(bucket: &CodexUsageBucket, ordinary_usage_allowed: Option<bool>, threshold: Threshold, now: Instant) -> Assessment {
    let hard = codex_hard_limit(bucket, ordinary_usage_allowed);
    assess_windows(codex_windows(bucket.primary.as_ref(), bucket.secondary.as_ref()), threshold, hard, now)
}

fn codex_bucket<'a>(evidence: &'a CodexUsageEvidence, model: Option<&str>) -> Option<&'a CodexUsageBucket> {
    let Some(model) = model else { return Some(&evidence.account) };
    if let Some(bucket) = evidence.model_buckets.get(model) {
        return Some(bucket);
    }
    let mut matched = evidence.model_buckets.values().filter(|bucket| bucket.normal_model_slug.as_deref() == Some(model));
    let first = matched.next().unwrap_or(&evidence.account);
    matched.next().is_none().then_some(first)
}

fn codex_hard_limit(bucket: &CodexUsageBucket, ordinary_usage_allowed: Option<bool>) -> bool {
    let explicit = bucket.rate_limit_reached_type.is_some_and(|reached| reached != CodexLimitReached::Unknown);
    let no_credits = bucket.credits.as_ref().is_some_and(|credits| !credits.has_credits && !credits.unlimited);
    let credits_can_continue = bucket.credits.as_ref().is_some_and(|credits| credits.has_credits || credits.unlimited);
    !credits_can_continue && (explicit || (ordinary_usage_allowed == Some(false) && no_credits))
}

pub(super) fn assess_antigravity(usage: &AntigravityUsage, threshold: Threshold, model: Option<&str>, now: Instant) -> Assessment {
    let (buckets, evidence) = match usage {
        AntigravityUsage::Ok { buckets, fetched_at, evidence: Some(evidence) } if fresh(*fetched_at, now) => (buckets, evidence),
        AntigravityUsage::CliMissing => return Assessment::CliMissing,
        _ => return Assessment::Unavailable,
    };
    let Some(model) = model.or(evidence.default_model.as_deref()).map(str::to_ascii_lowercase) else { return Assessment::Unavailable };
    let prefix = if model.starts_with("claude") || model.starts_with("gpt") {
        "3p-"
    } else if model.starts_with("gemini") && !model.contains("orchestrator") {
        "gemini-"
    } else {
        return Assessment::Unavailable;
    };
    let active: Vec<_> = buckets.iter().filter(|bucket| bucket.id.starts_with(prefix)).collect();
    let labels = antigravity_labels(&active);
    assess_windows(antigravity_windows(&active, &labels), threshold, evidence.included_usage_is_hard_limit, now)
}

fn assess_windows<'a>(
    windows: impl Iterator<Item = Window<'a>>,
    threshold: Threshold,
    hard: bool,
    now: Instant,
) -> Assessment {
    let all: Vec<_> = windows.collect();
    let ceiling = threshold.percent();
    let trusted = |window: &&Window<'_>| {
        window.percent.is_finite() && window.percent >= 0.0 && window.resets_at.is_none_or(|reset| reset.is_after(&now))
    };
    let verdict = check_windows(
        all.iter().filter(trusted).filter(|_| matches!(threshold, Threshold::Ceiling(_)) || hard).copied(),
        threshold,
        now,
    );
    if !verdict.clear {
        return Assessment::Limit(verdict);
    }
    if all.is_empty() || all.iter().any(|window| !trusted(&window) || window.percent >= f64::from(ceiling)) {
        return Assessment::Unavailable;
    }
    Assessment::Headroom
}

fn fresh(at: Instant, now: Instant) -> bool {
    let age = at.until(&now);
    (TimeDelta::zero()..MAX_SAMPLE_AGE).contains(&age)
}

pub(super) fn unreadable(provider: &str, ceiling: i32, now: Instant) -> Verdict {
    Verdict::hold(
        now.plus(UNREADABLE_RECHECK),
        format!("{provider} usage can't be read, so the {ceiling}% ceiling can't be checked."),
    )
}

#[derive(Clone, Copy)]
struct Window<'a> {
    label: &'a str,
    percent: f64,
    resets_at: Option<Instant>,
}

fn check_windows<'a>(windows: impl Iterator<Item = Window<'a>>, threshold: Threshold, now: Instant) -> Verdict {
    let ceiling = threshold.percent();
    let over: Vec<_> = windows.filter(|window| window.percent >= f64::from(ceiling)).collect();
    let Some(worst) = over.iter().rev().max_by(|left, right| left.percent.total_cmp(&right.percent)) else {
        return Verdict::go();
    };
    let percent = round_half_up(worst.percent);
    let reason = match threshold {
        Threshold::Ceiling(_) => format!("{} is at {percent}%, at or over the {ceiling}% ceiling.", worst.label),
        Threshold::HardQuota => format!("{} reached its hard usage quota ({percent}%).", worst.label),
    };
    if over.iter().any(|window| window.resets_at.is_none()) {
        return Verdict::hold(now.plus(NO_RESET_RECHECK), reason);
    }
    let latest_reset = over.iter().filter_map(|window| window.resets_at).max().expect("every reset is known");
    let resume_at = latest_reset.plus(RESET_GRACE);
    Verdict::hold(if resume_at.is_after(&now) { resume_at } else { now.plus(RESET_GRACE) }, reason)
}

/// Half up, so 79.5% reads as 80%.
fn round_half_up(value: f64) -> i64 {
    (value + 0.5).floor() as i64
}

fn counts(window_key: &str, model: Option<&str>) -> bool {
    if ALWAYS.contains(&window_key) {
        return true;
    }
    window_key.strip_prefix("weekly_").zip(model).is_some_and(|(family, model)| is_of_family(model, family))
}

/// An alias and a versioned value both name their family as one of their parts: `opus[1m]`,
/// `claude-opus-4-8`.
fn is_of_family(model: &str, family: &str) -> bool {
    model.split(|separator: char| !separator.is_ascii_alphanumeric()).any(|part| part.eq_ignore_ascii_case(family))
}

#[cfg(test)]
#[path = "../../tests/unit/queue/usage_ceiling_tests.rs"]
mod tests;
