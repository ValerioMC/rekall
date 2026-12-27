use async_trait::async_trait;
use rekall_core::step::LoadedPrinciples;
use rekall_core::task::TaskPrincipleService;
use rekall_kernel::RekallError;
use serde_json::Value;

use crate::principle::shelf::{group_shelf, placed, text_of, Shelf};
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};

/// Lets a coding session add a language or a framework to the step it works and read its principles.
pub struct PrincipleLoadTool {
    principles: TaskPrincipleService,
}

impl PrincipleLoadTool {
    pub fn new(principles: TaskPrincipleService) -> Self {
        Self { principles }
    }
}

#[async_trait]
impl McpTool for PrincipleLoadTool {
    fn name(&self) -> &'static str {
        "rekall_load_principles"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::LOAD_PRINCIPLES
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string("anchors", "The task being worked, e.g. `task:RK-12`. Labels, never titles, and it has to name exactly one task.")
            .required_string_array("principles", "The languages and frameworks to load, `[\"TypeScript/Vue\"]`, as `<not-loaded>` writes them.")
            .optional_string("step", "The step's one-based number (`\"3\"`) or exact title. Omitted, the running step, else the first open one.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = AnchoredTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let names = args.optional_names("principles")?.filter(|names| !names.is_empty());
        let names = names.ok_or_else(|| ToolError::Illegal("'principles' is required".into()))?;
        let step = args.optional_string("step");
        let loaded = self
            .principles
            .load(target.project_label.as_deref(), &target.task_code, step.as_deref(), &names)
            .await
            .map_err(refused)?;
        Ok(report(loaded))
    }
}

fn refused(error: RekallError) -> ToolError {
    match error {
        RekallError::Conflict(message) => ToolError::Failure(message),
        other => told(other, QUALIFY_WITH_PROJECT),
    }
}

fn report(loaded: LoadedPrinciples) -> String {
    if loaded.groups.is_empty() {
        return texts::NOTHING_TO_LOAD.to_string();
    }
    let place = match loaded.step_number {
        Some(number) => format!("step {number} of `{}`", loaded.task_anchor),
        None => format!("`{}`", loaded.task_anchor),
    };
    let shelves: Vec<Shelf> = loaded.groups.into_iter().map(group_shelf).collect();
    let principles: Vec<String> = placed(&shelves).map(|(shelf, principle)| text_of(shelf, principle)).collect();
    texts::PRINCIPLES_LOADED_REPORT.replacen("%s", &place, 1).replacen("%s", &principles.join("\n\n"), 1)
}

#[cfg(test)]
#[path = "../../tests/unit/principle/principle_load_tool_tests.rs"]
mod tests;
