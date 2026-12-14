use std::collections::HashMap;

use chrono::TimeDelta;
use rekall_core::claude::{
    SessionKind, TaskWork, TerminalEnded, TerminalMode, TerminalOpening, TerminalQuota,
};
use rekall_kernel::{Id, Result};

use super::super::usage_ceiling::{Assessment, Threshold, Verdict, NO_RESET_RECHECK, RESET_GRACE};
use super::switching::switch_detail;
use super::{Active, DeferredOpening, Worker};

const ACTIVE_USAGE_INTERVAL: TimeDelta = TimeDelta::seconds(15);

impl Worker {
    pub(super) async fn on_session_ended(&mut self, ended: TerminalEnded) -> Result<()> {
        if let Some(generation) = self
            .active
            .iter()
            .find(|active| active.terminal_id == ended.terminal_id && active.shutdown_unverified)
            .map(|active| active.generation)
        {
            self.forget(generation);
            return self.advance(false).await;
        }
        if let Some(quota) = ended.quota {
            if self.session_quota(quota, true).await? {
                return Ok(());
            }
        }
        self.session_ended(ended.terminal_id).await
    }

    pub(super) async fn session_quota(
        &mut self,
        quota: TerminalQuota,
        stopped: bool,
    ) -> Result<bool> {
        let Some(current) = self
            .active
            .iter()
            .find(|active| {
                !active.closing
                    && active.terminal_id == quota.terminal_id
                    && active.provider == quota.provider
            })
            .cloned()
        else {
            return Ok(false);
        };
        let now = (self.clock)();
        if quota.resets_at.is_some_and(|reset| !reset.is_after(&now))
            || !self.queue.snapshot().await?.auto_switch_provider
        {
            return Ok(false);
        }
        if !stopped && self.terminals.pending_quota(quota.terminal_id) != Some(quota) {
            return Ok(false);
        }
        let until = quota.resets_at.map_or_else(
            || now.plus(NO_RESET_RECHECK),
            |reset| reset.plus(RESET_GRACE),
        );
        let reason = format!(
            "{} reported that the session's usage quota is exhausted.",
            quota.provider.label()
        );
        let generation = current.generation;
        self.restart_at_quota(current, Verdict::hold(until, reason), stopped)
            .await?;
        Ok(!stopped
            || self
                .active_of(generation)
                .is_none_or(|active| active.closing))
    }

    pub(super) async fn poll_quota(&mut self) -> Result<()> {
        let now = (self.clock)();
        let poll_usage = self
            .next_usage_check
            .is_none_or(|next| !now.is_before(&next));
        if poll_usage {
            self.next_usage_check = Some(now.plus(ACTIVE_USAGE_INTERVAL));
        }
        let mut readings = HashMap::new();
        for current in self.active.clone() {
            if current.closing || self.stopping() || !self.eligible_live_session(&current) {
                continue;
            }
            if let Some(quota) = self.terminals.pending_quota(current.terminal_id) {
                if self.session_quota(quota, false).await? {
                    continue;
                }
            }
            if !poll_usage {
                continue;
            }
            let reading = match readings.entry(current.provider) {
                std::collections::hash_map::Entry::Occupied(entry) => entry.into_mut(),
                std::collections::hash_map::Entry::Vacant(entry) => {
                    entry.insert(self.usage.sample(current.provider, false).await)
                }
            };
            let model = self.terminals.usage_model(current.terminal_id);
            if let Assessment::Limit(limit) =
                reading.assess(Threshold::HardQuota, model.as_deref(), (self.clock)())
            {
                self.restart_at_quota(current, limit, false).await?;
            }
        }
        Ok(())
    }

    fn eligible_live_session(&self, current: &Active) -> bool {
        self.terminals
            .get(current.terminal_id)
            .is_some_and(|session| {
                session.live
                    && session.task_id == Some(current.task_id)
                    && !session.awaiting_permission
                    && (session.kind == SessionKind::Chat || session.skip_permissions)
            })
    }

    async fn restart_at_quota(
        &mut self,
        mut current: Active,
        limit: Verdict,
        stopped: bool,
    ) -> Result<()> {
        if self.stopping() || (!stopped && !self.eligible_live_session(&current)) {
            return Ok(());
        }
        let before = self.work.read(current.task_id).await?;
        if !before.has_work() {
            return self.finish_claimed_work(&current, &before, stopped).await;
        }
        let snapshot = self.queue.snapshot().await?;
        if self.stopping()
            || !snapshot.auto_switch_provider
            || (!stopped && !self.eligible_live_session(&current))
        {
            return Ok(());
        }
        let after = if stopped {
            self.mark_closing(current.generation);
            match self.released_work(&current).await {
                Ok(work) => work,
                Err(failure) => return self.fail_handoff(&current, &failure).await,
            }
        } else {
            let Some(released) = self
                .close_for_restart(&current, "The provider reached its usage quota.")
                .await?
            else {
                return Ok(());
            };
            released
        };
        if !after.has_work() {
            return self.finish_after_shutdown(&current, &after).await;
        }
        if after.last_settled_at > current.last_settled_at {
            current.exhausted.clear();
        }
        current.exhausted.insert(current.provider, limit.clone());
        self.resume_interrupted(current, limit, snapshot.ceiling_percent.unwrap_or(100))
            .await
    }

    async fn finish_claimed_work(
        &mut self,
        current: &Active,
        work: &TaskWork,
        stopped: bool,
    ) -> Result<()> {
        if stopped {
            return self.finish_after_shutdown(current, work).await;
        }
        self.review(current.task_id).await
    }

    async fn resume_interrupted(
        &mut self,
        current: Active,
        limit: Verdict,
        ceiling: i32,
    ) -> Result<()> {
        let mut intended =
            TerminalOpening::renewing(&current.session, current.session.target(), None);
        intended.mode = TerminalMode::ResumeQuota;
        let replacement = self
            .replacement(&intended, None, ceiling, Some(&current.exhausted))
            .await;
        if self.stopping() {
            return Ok(());
        }
        let work = match self.released_work(&current).await {
            Ok(work) => work,
            Err(failure) => return self.fail_handoff(&current, &failure).await,
        };
        if !work.has_work() {
            return self.finish_after_shutdown(&current, &work).await;
        }
        let interrupted = self.interrupted_work(current.task_id).await?;
        match replacement {
            Some(opening) => {
                let detail = Some(switch_detail(
                    current.provider,
                    opening.provider,
                    &limit,
                    Some(&interrupted),
                ));
                self.open_after_shutdown(
                    &current,
                    opening,
                    &current.session.working_dir,
                    &work,
                    detail,
                )
                .await?;
                if let Some(active) = self
                    .active
                    .iter_mut()
                    .find(|active| active.item_id == current.item_id)
                {
                    active.exhausted = current.exhausted;
                }
                Ok(())
            }
            None => {
                let deferred = DeferredOpening {
                    opening: intended,
                    working_dir: current.session.working_dir.clone(),
                    exhausted: current.exhausted.clone(),
                    interrupted: Some(interrupted),
                };
                self.wait_after_shutdown(&current, deferred, limit).await
            }
        }
    }

    async fn interrupted_work(&self, task_id: Id) -> Result<String> {
        let progress = self.work.progress(task_id).await?;
        Ok(match progress.iter().position(|step| step.current) {
            Some(index) => format!("step {}", index + 1),
            None => "the unfinished task".into(),
        })
    }
}
