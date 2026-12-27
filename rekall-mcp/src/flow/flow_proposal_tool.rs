use async_trait::async_trait;
use rekall_core::flow::{FlowPlan, FlowProposalService, PlannedRoute, PlannedStep};
use rekall_core::step::{Staging, VisitBudget};
use serde::Deserialize;
use serde_json::Value;

use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};

/// Lets a session lay a flow whole on a task with no steps, or only finished ones: its steps and the routes between them,
/// ready to work, or as drafts a person promotes when the session is asked to propose.
pub struct FlowProposalTool {
    proposals: FlowProposalService,
}

impl FlowProposalTool {
    pub fn new(proposals: FlowProposalService) -> Self {
        Self { proposals }
    }
}

#[derive(Deserialize)]
struct StepArgument {
    title: String,
    guide: Option<String>,
    detail: Option<String>,
    #[serde(default)]
    routes: Vec<RouteArgument>,
    max_visits: Option<i32>,
    #[serde(default)]
    new_session: bool,
    principles: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct RouteArgument {
    outcome: String,
    to: TargetArgument,
}

/// A step number in the checklist, or `end`; some clients send the number as a string.
#[derive(Deserialize)]
#[serde(untagged)]
enum TargetArgument {
    Number(usize),
    Word(String),
}

#[async_trait]
impl McpTool for FlowProposalTool {
    fn name(&self) -> &'static str {
        "rekall_propose_flow"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::PROPOSE_FLOW
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The task to propose the flow for, e.g. `task:RK-12`. Labels, never titles, and it has \
                 to name exactly one task.",
            )
            .required_object_array(
                "steps",
                "The flow's steps in order, the first where it begins: `[{\"title\":\"Run the tests\",\"guide\":\"markdown\",\"detail\":\"markdown\",\
                 \"principles\":[\"Rust/Axum\"],\"max_visits\":3,\"routes\":[{\"outcome\":\"passed\",\"to\":\"end\"},{\"outcome\":\"app-error\",\"to\":3}]}]`. \
                 `to` is a step's one-based number in the task's whole checklist (in this list when nothing stays before it), or `end`; `max_visits` (1 to 99) and `new_session` (true opens a fresh session) are optional. \
                 `guide` is for the developer reviewing in the console, `detail` for the session that works the step, and `principles` the languages and frameworks its work touches, all as in `rekall_propose_step`.",
            )
            .optional_boolean(
                "draft",
                "True leaves the steps as drafts on the console's staging shelf for a person to promote; left out, the flow is ready to work.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = AnchoredTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let plan = plan_of(args.value("steps"))?;
        let staging = if args.flag("draft") { Staging::Draft } else { Staging::Ready };
        let proposed = self
            .proposals
            .propose(target.project_label.as_deref(), &target.task_code, &plan, staging)
            .await
            .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
        let report = if staging == Staging::Ready { texts::FLOW_LAID_REPORT } else { texts::PROPOSED_FLOW_REPORT };
        Ok(report
            .replacen("%d", &proposed.steps.to_string(), 1)
            .replacen("%s", if proposed.steps == 1 { "" } else { "s" }, 1)
            .replacen("%d", &proposed.routes.to_string(), 1)
            .replacen("%s", if proposed.routes == 1 { "" } else { "s" }, 1))
    }
}

/// The steps as an array, or as a string holding one: some clients serialise a nested argument.
pub(crate) fn plan_of(argument: Option<&Value>) -> Result<FlowPlan, ToolError> {
    let steps: Vec<StepArgument> = match argument {
        None => return Err(ToolError::Illegal("A flow needs its `steps`.".into())),
        Some(Value::String(text)) => serde_json::from_str(text),
        Some(array) => serde_json::from_value(array.clone()),
    }
    .map_err(|error| {
        ToolError::Illegal(format!(
            "'steps' is not a list of {{title, guide, detail, routes: [{{outcome, to}}]}} objects: {error}"
        ))
    })?;
    let planned = steps.into_iter().map(planned_step).collect::<Result<Vec<_>, _>>()?;
    Ok(FlowPlan::new(planned))
}

fn planned_step(step: StepArgument) -> Result<PlannedStep, ToolError> {
    let routes = step
        .routes
        .into_iter()
        .map(|route| Ok(PlannedRoute { to: target_index(&step.title, &route.to)?, outcome: route.outcome }))
        .collect::<Result<Vec<_>, ToolError>>()?;
    let max_visits = step.max_visits.map(VisitBudget::new).transpose().map_err(|e| told(e, ""))?;
    Ok(PlannedStep { title: step.title, guide: step.guide, detail: step.detail, routes, max_visits, starts_session: step.new_session, principles: step.principles })
}

/// The zero-based step a route's `to` names, or `None` for the end of the flow.
fn target_index(step_title: &str, target: &TargetArgument) -> Result<Option<usize>, ToolError> {
    let number = match target {
        TargetArgument::Number(number) => Some(*number),
        TargetArgument::Word(word) if word.trim().eq_ignore_ascii_case("end") => return Ok(None),
        TargetArgument::Word(word) => word.trim().parse::<usize>().ok(),
    };
    match number {
        Some(number) if number >= 1 => Ok(Some(number - 1)),
        _ => Err(ToolError::Illegal(format!(
            "A route of '{step_title}' leads nowhere: `to` is a step's one-based number in the checklist, or `end`."
        ))),
    }
}

#[cfg(test)]
#[path = "../../tests/unit/flow/flow_proposal_tool_tests.rs"]
mod tests;
