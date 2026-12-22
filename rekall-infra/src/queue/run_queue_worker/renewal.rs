//! Opening a fresh session on the same item when the one in hand has spent its steps.

use rekall_kernel::{RekallError, Result};
use rekall_core::claude::{TaskWork, TerminalOpening, TerminalView};
use rekall_core::queue::Verdict;
use rekall_store::RunQueueItemState;
use tracing::{info, warn};

use super::review::finished;
use super::switching::OpeningDecision;
use super::{Active, DeferredOpening, Worker};

impl Worker {
    /// Close the terminal that ended its session and open another on the same item, which stays
    /// `Running`. Decided again here, after the grace: a session that went on to the next step
    /// by itself keeps its terminal.
    pub(super) async fn renew(&mut self, generation: u64) -> Result<()> {
        if !self.is_current(generation) {
            return Ok(());
        }
        let current = self.active_of(generation).expect("checked above");
        if current.closing {
            return Ok(());
        }
        let work = self.work.read(current.task_id).await?;
        if !self.is_spent(current.terminal_id, &work) {
            return Ok(());
        }
        if self.queue.snapshot().await?.auto_switch_provider {
            return self.switch_at_boundary(generation).await;
        }
        self.mark_closing(generation);
        match self.terminals.renew(current.terminal_id, work.next_session_provider).await {
            Ok(renewed) => {
                self.forget(generation);
                self.track_session(current.item_id, current.task_id, &renewed, work.last_settled_at, current.detail);
                info!(terminal_id = %renewed.id, "Run queue: a new session opened on the next step");
                Ok(())
            }
            Err(failure) => {
                warn!(%failure, task_id = %current.task_id, "Run queue: the next session could not open");
                self.forget(generation);
                self.release_running_steps(current.task_id).await;
                self.queue
                    .mark_item(current.item_id, RunQueueItemState::Failed, Some(failure.message()))
                    .await?;
                self.advance(false).await
            }
        }
    }

    pub(super) async fn switch_at_boundary(&mut self, generation: u64) -> Result<()> {
        let Some(active) = self.active_mut(generation) else { return Ok(()) };
        active.boundary_queued = false;
        let current = active.clone();
        let Some(session) = self.boundary_session(&current) else { return Ok(()) };
        let work = self.work.read(current.task_id).await?;
        if !work.has_work() {
            return self.settle(generation, RunQueueItemState::Finished, finished(&work)).await;
        }
        if !work.running_step_ids.is_empty() {
            return Ok(());
        }
        let renew = work.session_is_spent(&session.started_at);
        let original = TerminalOpening::renewing(&session, session.target(), None);
        let planned = if renew {
            TerminalOpening::renewing(&session, session.target(), work.next_session_provider)
        } else {
            original.clone()
        };
        let snapshot = self.queue.snapshot().await?;
        if !snapshot.auto_switch_provider {
            return self.review(current.task_id).await;
        }
        let choice = self.choose_opening(planned.clone(), Some(&original), &snapshot, false, None).await;
        let after = self.work.read(current.task_id).await?;
        if after != work || self.boundary_session(&current).is_none() {
            return Ok(());
        }
        if matches!(&choice, OpeningDecision::Open { detail: None, .. }) && !renew {
            if let Some(active) = self.active_mut(generation) {
                active.last_settled_at = work.last_settled_at;
                active.exhausted.clear();
            }
            return Ok(());
        }
        let Some(after) = self.close_for_restart(&current, "The run queue reached a session checkpoint.").await? else {
            return Ok(());
        };
        if !after.has_work() {
            return self.finish_after_shutdown(&current, &after).await;
        }
        match choice {
            OpeningDecision::Open { opening, detail } => {
                self.open_after_shutdown(&current, opening, &session.working_dir, &after, detail).await
            }
            OpeningDecision::Hold(limit) => {
                let deferred = DeferredOpening {
                    opening: planned,
                    working_dir: session.working_dir,
                    exhausted: Default::default(),
                    interrupted: None,
                };
                self.wait_after_shutdown(&current, deferred, limit).await
            }
        }
    }

    fn boundary_session(&self, current: &Active) -> Option<TerminalView> {
        if current.closing || self.stopping() {
            return None;
        }
        self.terminals.get(current.terminal_id).filter(|session| {
            session.live && session.task_id == Some(current.task_id) && !session.awaiting_permission
        })
    }

    pub(super) async fn close_for_restart(&mut self, current: &Active, reason: &str) -> Result<Option<TaskWork>> {
        if self.stopping() {
            return Ok(None);
        }
        self.mark_closing(current.generation);
        match self.terminals.close_for_handoff(current.terminal_id, reason).await {
            Ok(Some(_)) => {}
            Ok(None) => {
                if let Some(active) = self.active_mut(current.generation) {
                    active.closing = false;
                }
                return Ok(None);
            }
            Err(failure) => {
                self.fail_handoff(current, &failure).await?;
                return Ok(None);
            }
        }
        match self.released_work(current).await {
            Ok(after) => Ok(Some(after)),
            Err(failure) => {
                self.fail_handoff(current, &failure).await?;
                Ok(None)
            }
        }
    }

    pub(super) async fn released_work(&self, current: &Active) -> Result<TaskWork> {
        let work = self.work.read(current.task_id).await?;
        if !work.running_step_ids.is_empty() {
            return Err(RekallError::conflict("The task still has running work after shutdown."));
        }
        Ok(work)
    }

    pub(super) async fn finish_after_shutdown(&mut self, current: &Active, after: &TaskWork) -> Result<()> {
        self.forget(current.generation);
        self.queue.mark_item(current.item_id, RunQueueItemState::Finished, Some(finished(after))).await?;
        self.advance(false).await
    }

    pub(super) async fn open_after_shutdown(
        &mut self,
        current: &Active,
        opening: TerminalOpening,
        directory: &str,
        work: &TaskWork,
        detail: Option<String>,
    ) -> Result<()> {
        if self.stopping() {
            return Ok(());
        }
        let opened = match self.terminals.open_for_handoff(opening, directory).await {
            Ok(opened) => opened,
            Err(failure) => return self.fail_handoff(current, &failure).await,
        };
        let detail = detail.or_else(|| current.detail.clone());
        self.forget(current.generation);
        self.track_session(current.item_id, current.task_id, &opened, work.last_settled_at, detail.clone());
        info!(item_id = %current.item_id, terminal_id = %opened.id, provider = opened.provider.label(), ?detail, "Run queue: opened a new session");
        self.queue.mark_item(current.item_id, RunQueueItemState::Running, detail.as_deref()).await
    }

    pub(super) async fn fail_handoff(&mut self, current: &Active, failure: &RekallError) -> Result<()> {
        warn!(%failure, task_id = %current.task_id, terminal_id = %current.terminal_id, "Run queue: handoff failed");
        if self.terminals.get(current.terminal_id).is_some() {
            if let Some(active) = self.active_mut(current.generation) {
                active.shutdown_unverified = true;
            }
        } else {
            self.forget(current.generation);
        }
        self.queue.mark_item(current.item_id, RunQueueItemState::Failed, Some(failure.message())).await?;
        self.advance(false).await
    }

    pub(super) async fn wait_after_shutdown(
        &mut self,
        current: &Active,
        deferred: DeferredOpening,
        limit: Verdict,
    ) -> Result<()> {
        self.forget(current.generation);
        let detail = match &deferred.interrupted {
            Some(interrupted) => {
                let reason = limit.reason.as_deref().unwrap_or("The provider reached its usage limit.");
                let retry = limit.resume_at.map_or_else(String::new, |at| format!(" Recheck at {at}."));
                Some(format!("Waiting to resume {interrupted}. {reason}{retry}"))
            }
            None => limit.reason.clone(),
        };
        self.deferred_openings.insert(current.item_id, deferred);
        self.queue.mark_item(current.item_id, RunQueueItemState::Queued, detail.as_deref()).await?;
        if self.active.is_empty() {
            self.queue.hold(limit.resume_at, limit.reason.as_deref()).await?;
        }
        Ok(())
    }
}
