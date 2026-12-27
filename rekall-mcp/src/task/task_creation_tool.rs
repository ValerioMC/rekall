use async_trait::async_trait;
use rekall_core::flow::FlowPlan;
use rekall_core::task::TaskKind;
use rekall_core::task::{Created, TaskAuthoringService, TaskBrief};
use serde_json::Value;

use crate::flow::plan_of;
use rekall_core::ProjectRef;

use crate::tool::{told, Anchor, AnchoredProject, Arguments};
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;

/// Lets a session create a task or an epic in a project, with a description and a first checklist or
/// flow, optionally under an epic. The task starts `TODO` and its steps start open, sessions and
/// routes included: it can create, nothing else.
pub struct TaskCreationTool {
    tasks: TaskAuthoringService,
}

impl TaskCreationTool {
    pub fn new(tasks: TaskAuthoringService) -> Self {
        Self { tasks }
    }
}

#[async_trait]
impl McpTool for TaskCreationTool {
    fn name(&self) -> &'static str {
        "rekall_create_task"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::CREATE_TASK
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string("anchors", "The project the task goes in, `project:vega`. A label, never a title. Add `company:acme` beside it when two companies share the label.")
            .required_string("title", "What the task is, short, under 200 characters.")
            .optional_string(
                "description",
                "Markdown: what the work is for, what it has to satisfy, what is out of scope.",
            )
            .optional_string("kind", "`task` (the default) or `epic`: a task that holds no steps and gathers other tasks.")
            .optional_string("epic", "The code of an epic of the same project to file the new task under: `RK-3`.")
            .optional_object_array(
                "steps",
                "Up to 20 steps, in order: `[{\"title\":\"Expose the report as a download\",\"guide\":\"markdown\",\"detail\":\"markdown\",\"new_session\":true,\"principles\":[\"Rust/Axum\"]}]`. \
                 `guide` (for the developer reviewing in the console), `detail` (for the session that works the step) and `new_session` (true opens a fresh session) are optional. `principles` lists the languages and frameworks the step's work touches, as in `rekall_propose_step`, and is required where the project follows any. Give a step `routes` \
                 (`[{\"outcome\":\"app-error\",\"to\":3}]`, `to` a step's one-based number or `end`) and optionally \
                 `max_visits` (1 to 99) to make the task a flow.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let project = project_ref(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let plan = plan_or_empty(args.value("steps"))?;
        let brief = TaskBrief {
            title: Some(args.required_string("title")?),
            description: args.optional_string("description"),
            kind: kind_of(args.optional_string("kind").as_deref())?,
            epic: args.optional_string("epic"),
        };
        let created = self.tasks.create(&project, &brief, &plan).await.map_err(|e| told(e, ""))?;
        Ok(report(&created))
    }
}

fn report(created: &Created) -> String {
    if created.kind == TaskKind::Epic {
        return texts::EPIC_CREATED_REPORT.replacen("%s", &created.title, 1).replacen("%s", &created.task_anchor, 2);
    }
    if created.routes > 0 {
        return texts::TASK_CREATED_FLOW_REPORT
            .replacen("%s", &created.title, 1)
            .replacen("%s", &created.task_anchor, 1)
            .replacen("%d", &created.steps.to_string(), 1)
            .replacen("%s", if created.steps == 1 { "" } else { "s" }, 1)
            .replacen("%d", &created.routes.to_string(), 1)
            .replacen("%s", if created.routes == 1 { "" } else { "s" }, 1)
            .replacen("%s", &created.task_anchor, 1);
    }
    texts::TASK_CREATED_REPORT
        .replacen("%s", &created.title, 1)
        .replacen("%s", &created.task_anchor, 1)
        .replacen("%d", &created.steps.to_string(), 1)
        .replacen("%s", if created.steps == 1 { "" } else { "s" }, 1)
        .replacen("%s", &created.task_anchor, 1)
}

/// `task` or `epic`, in any case; omitted, a task.
fn kind_of(argument: Option<&str>) -> Result<TaskKind, ToolError> {
    match argument.map(|kind| kind.trim().to_ascii_uppercase()) {
        None => Ok(TaskKind::Task),
        Some(kind) => TaskKind::value_of(&kind)
            .ok_or_else(|| ToolError::Illegal(format!("'kind' is `task` or `epic`, not '{}'.", kind.to_lowercase()))),
    }
}

fn project_ref(anchors: &[Anchor]) -> Result<ProjectRef, ToolError> {
    AnchoredProject::alone(anchors).ok_or_else(|| {
        ToolError::Failure("A task is created in one project: pass `project:<label>`, with `company:<name>` beside it when two companies share the label.".into())
    })
}

fn plan_or_empty(argument: Option<&Value>) -> Result<FlowPlan, ToolError> {
    match argument {
        None => Ok(FlowPlan::new(Vec::new())),
        steps => plan_of(steps),
    }
}

#[cfg(test)]
#[path = "../../tests/unit/task/task_creation_tool_tests.rs"]
mod tests;
