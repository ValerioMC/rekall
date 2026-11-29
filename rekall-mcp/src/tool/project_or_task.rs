use rekall_core::ProjectRef;

use crate::protocol::ToolError;

use super::{Anchor, AnchoredProject, AnchoredTask};

/// A target that is a project's own matter: the project alone, or a task whose project it is.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProjectOrTask {
    pub project: Option<ProjectRef>,
    pub task_code: Option<String>,
}

impl ProjectOrTask {
    pub fn from(anchors: &[Anchor]) -> Result<Self, ToolError> {
        if anchors.iter().any(|anchor| anchor.is("task") || !anchor.is_qualified()) {
            let task = AnchoredTask::from(anchors)?;
            return Ok(Self { project: task.project_label.as_deref().map(ProjectRef::bare), task_code: Some(task.task_code) });
        }
        match AnchoredProject::alone(anchors) {
            Some(project) => Ok(Self { project: Some(project), task_code: None }),
            None => Err(ToolError::Failure(
                "This belongs to one project: pass `project:<label>` or `project:<label> task:<code>`, with \
                 `company:<name>` beside the label when two companies share it."
                    .into(),
            )),
        }
    }
}

#[cfg(test)]
#[path = "../../tests/unit/tool/project_or_task_tests.rs"]
mod tests;
