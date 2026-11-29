use async_trait::async_trait;
use rekall_core::context::SessionPictures;
use rekall_core::knowledge::{KnowledgeSourceService, TaskKnowledgeView};
use serde_json::Value;

use super::knowledge_base_text::knowledge_base_text;
use super::scan_text::scan_text;
use super::task_sources_text::task_sources_text;
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, Arguments, ProjectOrTask, QUALIFY_WITH_PROJECT};

/// Lets a session read what knowledge is written from: a task's record, finished steps in full, or a
/// project's due tasks, each beside what the knowledge base already says. It writes nothing.
pub struct ReadKnowledgeTool {
    sources: KnowledgeSourceService,
    pictures: SessionPictures,
}

impl ReadKnowledgeTool {
    pub fn new(sources: KnowledgeSourceService, pictures: SessionPictures) -> Self {
        Self { sources, pictures }
    }
}

#[async_trait]
impl McpTool for ReadKnowledgeTool {
    fn name(&self) -> &'static str {
        "rekall_read_knowledge"
    }

    fn description(&self) -> &'static str {
        texts::READ_KNOWLEDGE
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The task to read, `task:RK-12`, or the project to scan, `project:vega`. Labels, never titles, and it has to name \
                 exactly one.",
            )
            .optional_string("step", "Only with a task: one step, by its number in the checklist or its exact title.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = ProjectOrTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let step = args.optional_string("step");
        let report = match (&target.task_code, &target.project) {
            (Some(task_code), project) => {
                let read = self.sources.read_task(project.as_ref(), task_code, step.as_deref()).await;
                task_report(&read.map_err(|e| told(e, QUALIFY_WITH_PROJECT))?)
            }
            (None, Some(_)) if step.is_some() => return Err(ToolError::Illegal("'step' needs a task anchor beside it".into())),
            (None, Some(project)) => scan_text(&self.sources.read_project(project).await.map_err(|e| told(e, ""))?),
            (None, None) => return Err(ToolError::Illegal("Name a project, or a task".into())),
        };
        Ok(self.pictures.appended_to(report))
    }
}

fn task_report(read: &TaskKnowledgeView) -> String {
    format!("{}\n\n{}", task_sources_text(&read.task), knowledge_base_text(&read.base))
}

#[cfg(test)]
#[path = "../../tests/unit/knowledge/read_knowledge_tool_tests.rs"]
mod tests;
