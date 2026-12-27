use async_trait::async_trait;
use rekall_core::step::{NewStep, Staging, TaskStepService};
use serde_json::Value;

use crate::tool::{told, Anchor, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;

/// Lets a session add a step to a task's checklist: open and ready to work, or as a draft a person
/// promotes in the console when the session is asked to propose rather than build.
pub struct StepProposalTool {
    steps: TaskStepService,
}

impl StepProposalTool {
    pub fn new(steps: TaskStepService) -> Self {
        Self { steps }
    }
}

#[async_trait]
impl McpTool for StepProposalTool {
    fn name(&self) -> &'static str {
        "rekall_propose_step"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::PROPOSE_STEP
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The task to propose the step for, e.g. `task:RK-12`. Labels, never titles, and \
                 it has to name exactly one task.",
            )
            .required_string("title", "What the step delivers, as a short imperative line.")
            .optional_string(
                "guide",
                "Markdown for the developer who reviews the step in the console, pitched to `<developer>` when the context carries one: the scenario, why the design is cut this way, and what to check before accepting. Never sent to the session that works the step.",
            )
            .optional_string(
                "detail",
                "Markdown for the session that works the step: the files and layers, the contracts and refusals, the test command and how to tell it is done.",
            )
            .optional_string_array(
                "principles",
                "The languages and frameworks the step's work touches, `[\"Rust\", \"Rust/Axum\"]`: a framework brings its language, and an empty list says the step writes no code. Required when the project follows any language or framework.",
            )
            .optional_boolean(
                "new_session",
                "True makes this step open a fresh Claude session; left out, it joins the session the step before it runs in.",
            )
            .optional_boolean(
                "draft",
                "True leaves the step as a draft on the console's staging shelf for a person to promote; left out, it is ready to work.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = AnchoredTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let title = args.required_string("title")?;
        let guide = args.optional_string("guide");
        let detail = args.optional_string("detail");
        let principles = args.optional_names("principles")?;
        let staging = if args.flag("draft") { Staging::Draft } else { Staging::Ready };
        let proposed = self
            .steps
            .propose(
                target.project_label.as_deref(),
                &target.task_code,
                NewStep {
                    starts_session: args.flag("new_session"),
                    guide_markdown: guide.as_deref(),
                    principles: principles.as_deref(),
                    ..NewStep::titled(&title, detail.as_deref())
                },
                staging,
            )
            .await
            .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
        if staging == Staging::Ready {
            return Ok(texts::STEP_ADDED_REPORT.replacen("%s", &proposed.step.title, 1));
        }
        let count = proposed.draft_count;
        Ok(texts::PROPOSED_REPORT
            .replacen("%s", &proposed.step.title, 1)
            .replacen("%d", &count.to_string(), 1)
            .replacen("%s", if count == 1 { "" } else { "s" }, 1))
    }
}
