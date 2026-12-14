use std::collections::HashMap;

use rekall_core::claude::{SessionProvider, TerminalOpening};
use rekall_core::queue::{replacement_providers, Snapshot};
use rekall_kernel::Instant;

use super::super::usage_ceiling::{unreadable, Assessment, Threshold, Verdict};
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
            let verdict = self
                .usage
                .check(
                    intended.provider,
                    snapshot.ceiling_percent,
                    intended.model.as_deref(),
                    refresh,
                    &self.clock,
                )
                .await;
            return if verdict.clear {
                OpeningDecision::open(intended)
            } else {
                OpeningDecision::Hold(verdict)
            };
        }
        let threshold = snapshot
            .ceiling_percent
            .map_or(Threshold::HardQuota, Threshold::Ceiling);
        let ceiling = threshold.percent();
        let evidence = if let Some(limit) = deferred.and_then(|deferred| {
            held_for_provider(&deferred.exhausted, intended.provider, (self.clock)())
        }) {
            Assessment::Limit(limit.clone())
        } else {
            let reading = self.usage.sample(intended.provider, refresh).await;
            reading.assess(threshold, intended.model.as_deref(), (self.clock)())
        };
        let interruption = deferred.and_then(|deferred| deferred.interrupted.as_deref());
        match evidence {
            Assessment::Limit(limit) => {
                match self
                    .replacement(
                        &intended,
                        current,
                        ceiling,
                        deferred.map(|deferred| &deferred.exhausted),
                    )
                    .await
                {
                    Some(opening) => OpeningDecision::Open {
                        detail: Some(switch_detail(
                            intended.provider,
                            opening.provider,
                            &limit,
                            interruption,
                        )),
                        opening,
                    },
                    None => OpeningDecision::Hold(limit),
                }
            }
            Assessment::Unavailable | Assessment::CliMissing if interruption.is_some() => {
                let limit = unreadable(intended.provider.label(), ceiling, (self.clock)());
                match self
                    .replacement(
                        &intended,
                        None,
                        ceiling,
                        deferred.map(|deferred| &deferred.exhausted),
                    )
                    .await
                {
                    Some(opening) => OpeningDecision::Open {
                        detail: Some(switch_detail(
                            intended.provider,
                            opening.provider,
                            &limit,
                            interruption,
                        )),
                        opening,
                    },
                    None => OpeningDecision::Hold(limit),
                }
            }
            Assessment::Unavailable if snapshot.ceiling_percent.is_some() => OpeningDecision::Hold(
                unreadable(intended.provider.label(), ceiling, (self.clock)()),
            ),
            Assessment::Unavailable | Assessment::CliMissing | Assessment::Headroom => {
                OpeningDecision::Open {
                    opening: intended,
                    detail: interruption.map(|work| {
                        format!(
                            "Resuming {work} in the same working directory after the quota wait."
                        )
                    }),
                }
            }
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
