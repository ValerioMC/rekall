use async_trait::async_trait;
use rekall_core::context::SessionPictures;
use rekall_core::knowledge::{KnowledgeSourceService, TaskKnowledgeView};
use serde_json::Value;

use super::knowledge_base_text::knowledge_base_text;
use super::task_sources_text::task_sources_text;
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};

/// Lets a session read what knowledge is written from: a task's record, finished steps in full, and
/// what the knowledge base already says. It writes nothing.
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
            .required_string("anchors", "The task to read, e.g. `task:RK-12`. Labels, never titles, and it has to name exactly one task.")
            .optional_string("step", "One step, by its number in the checklist or its exact title; omitted, the whole task.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = AnchoredTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let project = target.project_label.as_deref().map(rekall_core::ProjectRef::bare);
        let read = self
            .sources
            .read_task(project.as_ref(), &target.task_code, args.optional_string("step").as_deref())
            .await
            .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
        Ok(self.pictures.appended_to(report(&read)))
    }
}

fn report(read: &TaskKnowledgeView) -> String {
    format!("{}\n\n{}", task_sources_text(&read.task), knowledge_base_text(&read.base))
}

#[cfg(test)]
#[path = "../../tests/unit/knowledge/read_knowledge_tool_tests.rs"]
mod tests;
