use std::sync::Arc;

use rekall_core::claude::TerminalHost;
use rekall_core::queue::{QueueRunner, RunQueueService, RunQueueSettings, RunQueueView};
use rekall_kernel::{Id, Instant, Result};
use rekall_store::run_queue::PARALLEL_SESSIONS_MIN;

use crate::queue::{QueueTaskCommand, RunQueueSettingsCommand};

const PLANNING_HANDOFF_REASON: &str = "Closed planning session to queue the task.";

/// Edits the queue, and wakes its worker when a change is one it would otherwise wait a tick for.
#[derive(Clone)]
pub struct RunQueueControlService {
    queue: RunQueueService,
    runner: Arc<dyn QueueRunner>,
    terminals: Arc<dyn TerminalHost>,
}

impl RunQueueControlService {
    pub fn new(queue: RunQueueService, runner: Arc<dyn QueueRunner>, terminals: Arc<dyn TerminalHost>) -> Self {
        Self { queue, runner, terminals }
    }

    pub async fn view(&self) -> Result<RunQueueView> {
        self.queue.view().await
    }

    pub async fn update_settings(&self, command: RunQueueSettingsCommand) -> Result<RunQueueView> {
        let updated = self.queue.update_settings(RunQueueSettings {
            ceiling_percent: command.ceiling_percent,
            auto_switch_provider: command.auto_switch_provider,
            skip_permissions: command.skip_permissions,
            model: command.model.as_deref(),
            effort: command.effort.as_deref(),
            session_kind: command.session_kind,
            parallel_sessions: command.parallel_sessions.unwrap_or(PARALLEL_SESSIONS_MIN),
        }).await?;
        self.runner.nudge();
        Ok(updated)
    }

    pub async fn add(&self, command: QueueTaskCommand) -> Result<RunQueueView> {
        self.enqueue(command, false).await
    }

    pub async fn run_in_queue(&self, command: QueueTaskCommand) -> Result<RunQueueView> {
        self.enqueue(command, true).await
    }

    async fn enqueue(&self, command: QueueTaskCommand, arm: bool) -> Result<RunQueueView> {
        if let Some(planning_session_id) = command.planning_session_id {
            self.queue.validate_enqueue(command.task_id, &command.launch).await?;
            self.terminals
                .close_planning_session(command.task_id, planning_session_id, PLANNING_HANDOFF_REASON)
                .await?;
        }
        let updated = if arm {
            self.queue.add_and_arm(command.task_id, command.launch).await?
        } else {
            self.queue.add(command.task_id, command.launch).await?
        };
        self.runner.nudge();
        Ok(updated)
    }

    pub async fn remove(&self, item_id: Id) -> Result<RunQueueView> {
        self.queue.remove(item_id).await
    }

    pub async fn move_to(&self, item_id: Id, index: i32) -> Result<RunQueueView> {
        self.queue.move_to(item_id, index).await
    }

    pub async fn clear_settled(&self) -> Result<RunQueueView> {
        self.queue.clear_settled().await
    }

    pub async fn start(&self, start_at: Option<Instant>) -> Result<RunQueueView> {
        self.runner.start(&self.queue, start_at).await
    }

    pub async fn stop(&self) -> Result<RunQueueView> {
        self.runner.stop().await
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/queue/service/run_queue_control_service_tests.rs"]
mod tests;
