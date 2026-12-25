use rekall_kernel::{Id, Instant};
use serde::Serialize;

use crate::claude::{ChatSessionState, PrincipleSeed, SessionKind, SessionProvider, TerminalConnectionView, TerminalMode, TerminalTarget};
use crate::knowledge::PageDiscussionTarget;

/// A live session as the console sees it. The task fields are empty on one opened on a project.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalView {
    pub id: Id,
    pub project_id: Id,
    pub task_id: Option<Id>,
    pub anchors: String,
    pub working_dir: String,
    pub project_label: String,
    pub task_code: Option<String>,
    pub task_title: Option<String>,
    pub mode: TerminalMode,
    /// Whether the session was given the task's steps to work, from the mode it opened in or from work typed into it later.
    pub works_steps: bool,
    /// The page or waiting proposal a `DISCUSS_PAGE` session is about; absent in every other mode.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub discussion: Option<PageDiscussionTarget>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub principle: Option<PrincipleSeed>,
    pub provider: SessionProvider,
    pub skip_permissions: bool,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub kind: SessionKind,
    pub live: bool,
    /// A chat session stopped on a permission prompt nobody has answered; always false for a terminal.
    pub awaiting_permission: bool,
    /// What a chat session is doing; absent for a terminal, which has no event stream.
    pub chat_state: Option<ChatSessionState>,
    pub started_at: Instant,
    pub last_activity_at: Instant,
    /// What the terminal's project reaches outside Rekall.
    pub connections: Vec<TerminalConnectionView>,
}

impl TerminalView {
    pub fn target(&self) -> TerminalTarget {
        match self.task_id {
            Some(task_id) => TerminalTarget::Task(task_id),
            None => TerminalTarget::Project(self.project_id),
        }
    }
}
