use std::collections::HashMap;

use rekall_core::claude::{SessionProvider, TerminalOpening};
use rekall_core::queue::{replacement_providers, unreadable, Assessment, Snapshot, Threshold, Verdict};
use rekall_kernel::Instant;

use super::{DeferredOpening, Worker};

pub(super) enum OpeningDecision {
    Open {
        opening: TerminalOpening,
        detail: Option<String>,
    },
    Hold(Verdict),
}

impl OpeningDecision {
    pub(super) fn open(opening: TerminalOpening) -> Self {
        Self::Open {
            opening,
            detail: None,
        }
    }
}

impl Worker {
    pub(super) async fn choose_opening(
        &self,
        intended: TerminalOpening,
        current: Option<&TerminalOpening>,
        snapshot: &Snapshot,
        refresh: bool,
        deferred: Option<&DeferredOpening>,
    ) -> OpeningDecision {
        if !snapshot.auto_switch_provider {
            return self
                .opening_under_ceiling(intended, snapshot.ceiling_percent, refresh)
                .await;
        }
        let threshold = snapshot
            .ceiling_percent
            .map_or(Threshold::HardQuota, Threshold::Ceiling);
        let ceiling = threshold.percent();
        let provider = intended.provider.label();
        let interruption = deferred.and_then(|deferred| deferred.interrupted.as_deref());
        match self.evidence(&intended, threshold, refresh, deferred).await {
            Assessment::Limit(limit) => {
                self.switch_or_hold(&intended, current, ceiling, limit, deferred)
                    .await
            }
            Assessment::Unavailable | Assessment::CliMissing if interruption.is_some() => {
                let limit = unreadable(provider, ceiling, (self.clock)());
                self.switch_or_hold(&intended, None, ceiling, limit, deferred)
                    .await
            }
            Assessment::Unavailable if snapshot.ceiling_percent.is_some() => {
                OpeningDecision::Hold(unreadable(provider, ceiling, (self.clock)()))
            }
            Assessment::Unavailable | Assessment::CliMissing | Assessment::Headroom => {
                OpeningDecision::Open {
                    opening: intended,
                    detail: interruption.map(resume_detail),
                }
            }
        }
    }

    async fn opening_under_ceiling(
        &self,
        intended: TerminalOpening,
        ceiling: Option<i32>,
        refresh: bool,
    ) -> OpeningDecision {
        let model = intended.model.as_deref();
        let verdict = self
            .usage
            .check(intended.provider, ceiling, model, refresh, &self.clock)
            .await;
        if verdict.clear {
            OpeningDecision::open(intended)
        } else {
            OpeningDecision::Hold(verdict)
        }
    }

    async fn evidence(
        &self,
        intended: &TerminalOpening,
        threshold: Threshold,
        refresh: bool,
        deferred: Option<&DeferredOpening>,
    ) -> Assessment {
        let known_limit = deferred.and_then(|deferred| {
            held_for_provider(&deferred.exhausted, intended.provider, (self.clock)())
        });
        if let Some(limit) = known_limit {
            return Assessment::Limit(limit.clone());
        }
        let reading = self.usage.sample(intended.provider, refresh).await;
        reading.assess(threshold, intended.model.as_deref(), (self.clock)())
    }

    async fn switch_or_hold(
        &self,
        intended: &TerminalOpening,
        current: Option<&TerminalOpening>,
        ceiling: i32,
        limit: Verdict,
        deferred: Option<&DeferredOpening>,
    ) -> OpeningDecision {
        let exhausted = deferred.map(|deferred| &deferred.exhausted);
        let Some(opening) = self
            .replacement(intended, current, ceiling, exhausted)
            .await
        else {
            return OpeningDecision::Hold(limit);
        };
        let interruption = deferred.and_then(|deferred| deferred.interrupted.as_deref());
        OpeningDecision::Open {
            detail: Some(switch_detail(
                intended.provider,
                opening.provider,
                &limit,
                interruption,
            )),
            opening,
        }
    }

    pub(super) async fn replacement(
        &self,
        intended: &TerminalOpening,
        current: Option<&TerminalOpening>,
        ceiling: i32,
        exhausted: Option<&HashMap<SessionProvider, Verdict>>,
    ) -> Option<TerminalOpening> {
        for provider in replacement_providers(intended.provider) {
            if exhausted.is_some_and(|exhausted| {
                held_for_provider(exhausted, provider, (self.clock)()).is_some()
            }) {
                continue;
            }
            let opening = match current.filter(|opening| opening.provider == provider) {
                Some(opening) => opening.clone(),
                None => TerminalOpening {
                    provider,
                    model: None,
                    effort: None,
                    ..intended.clone()
                },
            };
            let reading = self.usage.sample(provider, false).await;
            if matches!(
                reading.assess(
                    Threshold::Ceiling(ceiling),
                    opening.model.as_deref(),
                    (self.clock)()
                ),
                Assessment::Headroom
            ) {
                return Some(opening);
            }
        }
        None
    }
}

fn held_for_provider(
    exhausted: &HashMap<SessionProvider, Verdict>,
    provider: SessionProvider,
    now: Instant,
) -> Option<&Verdict> {
    exhausted
        .get(&provider)
        .filter(|limit| limit.resume_at.is_some_and(|at| now.is_before(&at)))
}

fn resume_detail(work: &str) -> String {
    format!("Resuming {work} in the same working directory after the quota wait.")
}

pub(super) fn switch_detail(
    from: SessionProvider,
    to: SessionProvider,
    limit: &Verdict,
    resumed: Option<&str>,
) -> String {
    let reason = limit
        .reason
        .as_deref()
        .unwrap_or("The provider reached its usage limit.");
    let switch = format!("Switched from {} to {}. {reason}", from.label(), to.label());
    match resumed {
        Some(resumed) => format!("{switch} Resuming {resumed} in the same working directory."),
        None => switch,
    }
}
