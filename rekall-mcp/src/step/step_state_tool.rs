use async_trait::async_trait;
use rekall_core::step::TaskStepState;
use rekall_core::check::CheckExecutionService;
use rekall_core::commit::{AutoCommitOutcome, AutoCommitService, PrincipleClaimService, StepClaim, StepSnapshotService};
use rekall_core::flow::{FlowMove, FlowRoute, FlowService};
use rekall_core::step::{TaskStepService, TaskStepView};
use serde_json::Value;

use crate::check::admit;
use crate::tool::{told, told_with_conflict, Anchor, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;

pub struct StepStateTool {
    principles: PrincipleClaimService,
    checks: CheckExecutionService,
    auto_commit: AutoCommitService,
    step_snapshots: StepSnapshotService,
    steps: TaskStepService,
    flow: FlowService,
}

impl StepStateTool {
    pub fn new(
        principles: PrincipleClaimService,
        checks: CheckExecutionService,
        auto_commit: AutoCommitService,
        step_snapshots: StepSnapshotService,
        steps: TaskStepService,
        flow: FlowService,
    ) -> Self {
        Self { principles, checks, auto_commit, step_snapshots, steps, flow }
    }

    async fn checks_passed_by_claim(&self, target: &AnchoredTask, step_ref: &str, requested: TaskStepState) -> Result<Option<String>, ToolError> {
        if requested != TaskStepState::Claimed {
            return Ok(None);
        }
        self.principles
            .require_loaded_for_step(target.project_label.as_deref(), &target.task_code, step_ref)
            .await
            .map_err(|e| told_with_conflict(e, QUALIFY_WITH_PROJECT))?;
        let report = self
            .checks
            .run_for_step_claim(target.project_label.as_deref(), &target.task_code, Some(step_ref))
            .await
            .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
        admit(report, texts::STEP_LEFT_AS_IT_WAS)
    }

    async fn report(
        &self,
        target: &AnchoredTask,
        flow_move: &FlowMove,
        raw_state: &str,
        checks_passed: Option<&str>,
        committed: Option<&AutoCommitOutcome>,
    ) -> Result<String, ToolError> {
        let moved = &flow_move.step;
        let anchor = target.anchor();
        let all = self.steps.find_by_task(moved.task_id).await?;
        let one_based = moved.position + 1;
        let mut out = format!(
            "Step {one_based} \"{}\" on `{anchor}` is now `{}`.\n",
            moved.title,
            moved.state.name().to_lowercase()
        );
        if moved.state.complete() {
            out.push_str(&claim_note(raw_state, flow_move.route.as_ref(), moved.state == TaskStepState::Done));
            if let Some(line) = checks_passed {
                out.push_str(line);
                out.push('\n');
            }
            if let Some(committed) = committed.filter(|c| !c.off()) {
                out.push('\n');
                out.push_str(&committed.describe());
                out.push('\n');
            }
        }
        if let Some(route) = &flow_move.route {
            out.push_str(&describe_route(&anchor, route));
            return Ok(out);
        }
        if let Some(line) = all.iter().find(|step| step.id == moved.id).and_then(names_the_session_may_lack) {
            out.push_str(&line);
        }
        // On a flow the next step is the one a claim routes to, never the next in list order.
        if all.iter().any(|step| !step.links.is_empty()) {
            return Ok(out);
        }
        match all.iter().find(|step| step.state == TaskStepState::Open) {
            Some(next) => out.push_str(&format!(
                "\nNext open step: {} \"{}\". Start it with `/rk {anchor} step:{} start`.",
                next.position + 1,
                next.title,
                next.position + 1
            )),
            None => {
                if !all.is_empty() && all.iter().all(|step| step.state.complete()) {
                    out.push_str("\nEvery step is claimed or done. This task is finished bar the review.");
                }
            }
        }
        Ok(out)
    }
}

fn names_the_session_may_lack(step: &TaskStepView) -> Option<String> {
    let opens_session = step.position == 0 || step.starts_session;
    if step.state != TaskStepState::Running || !opens_session || step.principles.is_empty() {
        return None;
    }
    Some(texts::STEP_NAMES_REPORT.replacen("%s", &step.principles.join(", "), 1))
}

/// What a claim means for the session. Mid-flow nobody reviews before the next step starts, so the
/// answer must not read as a hand-off.
fn claim_note(raw_state: &str, route: Option<&FlowRoute>, approved: bool) -> String {
    match route {
        Some(FlowRoute::Followed { .. }) => {
            "\nClaimed. The flow does not wait for the review: carry on with the next step, and write the wrapup once the flow is finished.\n"
                .to_string()
        }
        Some(FlowRoute::Ended { .. }) => "\nClaimed. Write the wrapup for this task now, describing the whole flow.\n".to_string(),
        None => {
            let lead = if approved {
                "The project approves a claimed step by itself, so it is done: nobody reviews it in the console. "
            } else if meant_done(raw_state) {
                "Marked `claimed`, not done: a session cannot tick the last box. "
            } else {
                "The work is finished and waiting for the console to accept it. "
            };
            format!("\n{lead}Write the wrapup for this task now if you have not, folding in what this step built.\n")
        }
    }
}

/// Where a claim on a flow sent the work, and the line that starts it.
fn describe_route(anchor: &str, route: &FlowRoute) -> String {
    match route {
        FlowRoute::Followed { outcome, next } => format!(
            "\nRouted by `{outcome}` to step {number} \"{}\", now open and current ({}). Start it now with \
             `/rk {anchor} step:{number} start`, without waiting for anyone.",
            next.title,
            next.visit_label(),
            number = next.position + 1
        ),
        FlowRoute::Ended { outcome: Some(outcome) } => {
            format!("\nRouted by `{outcome}` to the end of the flow: it is finished bar the review.")
        }
        FlowRoute::Ended { outcome: None } => "\nThat step has no routes out: the flow is finished bar the review.".to_string(),
    }
}

fn parse_state(raw: &str) -> Result<TaskStepState, ToolError> {
    let value = rekall_kernel::jstr::strip(raw).to_lowercase().replace(['-', ' '], "_");
    match value.as_str() {
        "running" | "run" | "start" | "started" | "starting" | "begin" | "in_progress" | "progress" => Ok(TaskStepState::Running),
        "claimed" | "claim" | "done" | "complete" | "completed" | "finish" | "finished" => Ok(TaskStepState::Claimed),
        "open" | "reopen" | "stop" | "abandon" | "todo" | "back" => Ok(TaskStepState::Open),
        _ => Err(ToolError::Failure(format!("`state` is one of `running`, `claimed` or `open`. Got `{raw}`."))),
    }
}

fn meant_done(raw: &str) -> bool {
    let value = rekall_kernel::jstr::strip(raw).to_lowercase();
    value == "done" || value == "complete" || value == "completed"
}

#[async_trait]
impl McpTool for StepStateTool {
    fn name(&self) -> &'static str {
        "rekall_step"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::STEP
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The task the step is on, e.g. `task:RK-12`. Labels, never titles, and it has to \
                 name exactly one task.",
            )
            .required_string("step", "Which step: its one-based position in the checklist (`\"3\"`), or its exact title.")
            .required_string(
                "state",
                "`running` when you start it, `claimed` when you are finished with it, or `open` to put it back. Never \
                 `done`: the console ticks that.",
            )
            .optional_string(
                "outcome",
                "Only with `claimed`, on a task whose steps carry routes: what happened, as the route names it \
                 (`passed`, `app-error`). Rekall follows that route to the next step. Not needed when the step has \
                 one route or none.",
            )
            .optional_string(
                "report",
                "Only with `claimed`, on a flow: what you saw, in markdown, kept with this move for the step the \
                 flow goes to next. Give one whenever the outcome is a failure: the failing job or check, the error \
                 and where it points. The step that fixes it reads it from there, not from your memory.",
            )
            .optional_string(
                "commit_message",
                "Only with `claimed`, and only read on an auto-commit project: the commit message. First line a \
                 Conventional Commits subject (`feat: …`, `fix: …`), under 72 characters. Then a blank line and a body \
                 of two to five sentences on what the change does and why, in plain prose. No list of files.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = AnchoredTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let step_ref = args.required_string("step")?;
        let raw_state = args.required_string("state")?;
        let commit_message = args.optional_string("commit_message");
        let outcome = args.optional_string("outcome");
        let report = args.optional_string("report");
        let requested = parse_state(&raw_state)?;
        let checks_passed = self.checks_passed_by_claim(&target, &step_ref, requested).await?;

        let (flow_move, committed) = if requested == TaskStepState::Claimed {
            let claim = StepClaim {
                project_label: target.project_label.as_deref(), task_code: &target.task_code, step: &step_ref,
                outcome: outcome.as_deref(), report: report.as_deref(), message: commit_message.as_deref(),
            };
            let (moved, committed) = self.auto_commit.claim_step(&self.flow, claim).await.map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
            (moved, Some(committed))
        } else {
            let moved = self.flow
                .transition(target.project_label.as_deref(), &target.task_code, Some(&step_ref), requested, outcome.as_deref(), report.as_deref())
                .await.map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
            (moved, None)
        };
        if flow_move.started {
            self.step_snapshots.take(flow_move.step.task_id, Some(flow_move.step.id)).await;
        }
        self.report(&target, &flow_move, &raw_state, checks_passed.as_deref(), committed.as_ref()).await
    }
}

#[cfg(test)]
#[path = "../../tests/unit/step/step_state_tool_tests.rs"]
mod tests;
