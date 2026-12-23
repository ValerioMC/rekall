use std::sync::Arc;

use rekall_core::claude::{TerminalHost, TerminalOpening, TerminalTarget, TerminalView};
use rekall_core::knowledge::KnowledgePageDiscussionService;
use rekall_core::worktree::TaskWorktreeService;
use rekall_kernel::{Id, RekallError, Result};

use crate::terminal::OpenTerminalCommand;

const CLOSED_FROM_THE_CONSOLE: &str = "Closed from the console.";

#[derive(Clone)]
pub struct TerminalService {
    host: Arc<dyn TerminalHost>,
    worktrees: TaskWorktreeService,
    discussions: KnowledgePageDiscussionService,
}

impl TerminalService {
    pub fn new(host: Arc<dyn TerminalHost>, worktrees: TaskWorktreeService, discussions: KnowledgePageDiscussionService) -> Self {
        Self { host, worktrees, discussions }
    }

    pub fn list(&self) -> Vec<TerminalView> {
        self.host.list()
    }

    pub fn get(&self, id: Id) -> Result<TerminalView> {
        self.host.get(id).ok_or_else(|| no_terminal(id))
    }

    /// A project alone has nothing to work or plan, so a terminal on it draws a diagram, records
    /// the inventory or assesses an advisory.
    pub async fn open(&self, command: OpenTerminalCommand) -> Result<TerminalView> {
        if matches!(command.target, TerminalTarget::Project(_)) && !command.mode.works_on_a_project() {
            return Err(RekallError::illegal(
                "A terminal on a project only generates a diagram, records the inventory or assesses an advisory. Open one on a task to work or plan.",
            ));
        }
        self.require_discussable_knowledge(&command).await?;
        self.give_work_its_branch(&command).await?;
        self.host.open(opening_of(command)).await
    }

    /// A knowledge discussion opens on a project only, and one about a page only on a page or proposal that can be discussed: the refusals of the discussion read come through before anything is spawned.
    async fn require_discussable_knowledge(&self, command: &OpenTerminalCommand) -> Result<()> {
        if !command.mode.discusses_knowledge() {
            return Ok(());
        }
        let TerminalTarget::Project(project_id) = command.target else {
            return Err(RekallError::illegal("A knowledge discussion opens on a project, not on a task."));
        };
        let Some(target) = command.mode.page_discussion() else { return Ok(()) };
        self.discussions.read_on_project(project_id, target).await.map(|_| ())
    }

    /// Work on a task of a project that keeps tasks on branches starts in the task's own worktree,
    /// whichever way the session was opened.
    async fn give_work_its_branch(&self, command: &OpenTerminalCommand) -> Result<()> {
        let TerminalTarget::Task(task_id) = command.target else { return Ok(()) };
        if !command.mode.follows_steps() || !self.worktrees.requires_branch(task_id).await? {
            return Ok(());
        }
        self.worktrees.ensure(task_id).await.map(|_| ())
    }

    pub async fn close(&self, id: Id) -> Result<()> {
        match self.host.close(id, CLOSED_FROM_THE_CONSOLE).await {
            Some(_) => Ok(()),
            None => Err(no_terminal(id)),
        }
    }
}

fn opening_of(command: OpenTerminalCommand) -> TerminalOpening {
    TerminalOpening {
        target: command.target,
        provider: command.provider,
        skip_permissions: command.skip_permissions,
        model: command.model,
        effort: command.effort,
        mode: command.mode,
        kind: command.kind,
    }
}

fn no_terminal(id: Id) -> RekallError {
    RekallError::not_found_msg(format!("No terminal with id {id}"))
}

#[cfg(test)]
#[path = "../../../tests/unit/terminal/service/terminal_service_tests.rs"]
mod tests;
