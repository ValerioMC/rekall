use rekall_kernel::{Id, RekallError, Result};
use rekall_store::{step_link, step_visit, task_step, TaskStepState};

use crate::flow::{choose_route, FlowMove, FlowRoute, StepLinkService, StepVisitService};
use crate::step::{TaskStepService, TaskStepView};
use crate::{in_write, load, text_rule, Ctx, Tx};

/// A session's move through a task's steps, routed when the task is a flow: a start enters the
/// step, a claim leaves it by its outcome and opens the step that outcome leads to. On a plain
/// checklist it is the step move alone. Claiming a claimed step again moves nothing.
#[derive(Clone)]
pub struct FlowService {
    ctx: Ctx,
    steps: TaskStepService,
    links: StepLinkService,
    visits: StepVisitService,
}

impl FlowService {
    pub fn new(ctx: Ctx, steps: TaskStepService, links: StepLinkService, visits: StepVisitService) -> Self {
        Self { ctx, steps, links, visits }
    }

    pub async fn transition(
        &self,
        project_label: Option<&str>,
        task_label: &str,
        step_ref: Option<&str>,
        target: TaskStepState,
        outcome: Option<&str>,
        report: Option<&str>,
    ) -> Result<FlowMove> {
        in_write!(&self.ctx, |tx| {
            self.transition_in(&mut tx, project_label, task_label, step_ref, target, outcome, report).await
        })
    }

    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn transition_in(
        &self,
        tx: &mut Tx,
        project_label: Option<&str>,
        task_label: &str,
        step_ref: Option<&str>,
        target: TaskStepState,
        outcome: Option<&str>,
        report: Option<&str>,
    ) -> Result<FlowMove> {
        let task = load::resolve_task(tx.db(), project_label, task_label).await?;
        let is_flow = self.links.is_flow_in(tx, task.id).await?;
        let outcome = outcome_for(is_flow, target, outcome)?;
        let report = report_for(is_flow, target, report)?;
        let claimed_again = self.is_repeated_claim_in(tx, task.id, step_ref, target).await?;
        if claimed_again {
            refuse_route_of_repeated_claim(outcome.as_deref(), report.as_deref())?;
        }
        let started = self.is_start_in(tx, task.id, step_ref, target).await?;
        let mut moved = self.steps.transition_in(tx, &task, step_ref, target).await?;
        if target == TaskStepState::Claimed {
            moved = self.steps.approve_claim_in(tx, &task, moved).await?;
        }
        let route = match (is_flow, target) {
            (true, TaskStepState::Running) => {
                self.visits.enter_in(tx, &moved).await?;
                None
            }
            (true, TaskStepState::Claimed) if !claimed_again => Some(self.leave_by(tx, &moved, outcome.as_deref(), report).await?),
            _ => None,
        };
        self.steps.publish_in(tx, task.id).await?;
        Ok(FlowMove { step: self.steps.view_in(tx, &moved).await?, route, started })
    }

    async fn is_start_in(&self, tx: &Tx, task_id: Id, step_ref: Option<&str>, target: TaskStepState) -> Result<bool> {
        if target != TaskStepState::Running {
            return Ok(false);
        }
        Ok(load::resolve_step(tx.db(), task_id, step_ref).await?.state != TaskStepState::Running)
    }

    async fn is_repeated_claim_in(&self, tx: &Tx, task_id: Id, step_ref: Option<&str>, target: TaskStepState) -> Result<bool> {
        if target != TaskStepState::Claimed {
            return Ok(false);
        }
        Ok(load::resolve_step(tx.db(), task_id, step_ref).await?.state == TaskStepState::Claimed)
    }

    /// Forgets where the flow went: every visit is dropped and the counts start from zero. The
    /// steps keep their states, since those are the person's review.
    pub async fn reset(&self, task_id: Id) -> Result<Vec<TaskStepView>> {
        in_write!(&self.ctx, |tx| {
            load::task_or_unknown(tx.db(), task_id).await?;
            self.visits.clear_in(&tx, task_id).await?;
            self.steps.publish_in(&mut tx, task_id).await?;
            self.steps.find_by_task_in(&mut tx, task_id).await
        })
    }

    /// Closes the visit on `claimed` by the route its outcome names and enters that route's step.
    async fn leave_by(&self, tx: &Tx, claimed: &task_step::Model, outcome: Option<&str>, report: Option<String>) -> Result<FlowRoute> {
        let outgoing = self.links.routes_from_in(tx, claimed.id).await?;
        let Some(link) = choose_route(&claimed.title, &outgoing, outcome)? else {
            self.visits.leave_in(tx, claimed, None, report).await?;
            return Ok(FlowRoute::Ended { outcome: None });
        };
        self.visits.leave_in(tx, claimed, Some(link.outcome.clone()), report).await?;
        let Some(next_step_id) = link.to_step_id else {
            return Ok(FlowRoute::Ended { outcome: Some(link.outcome.clone()) });
        };
        Ok(FlowRoute::Followed { outcome: link.outcome.clone(), next: Box::new(self.enter_step(tx, next_step_id).await?) })
    }

    async fn enter_step(&self, tx: &Tx, step_id: Id) -> Result<TaskStepView> {
        let next = self.steps.reopen_for_route_in(tx, step_id).await?;
        self.visits.enter_in(tx, &next).await?;
        self.steps.view_in(tx, &next).await
    }
}

fn refuse_route_of_repeated_claim(outcome: Option<&str>, report: Option<&str>) -> Result<()> {
    if outcome.is_none() && report.is_none() {
        return Ok(());
    }
    Err(RekallError::illegal(
        "That step is already claimed, so nothing moves: claim it again without an outcome or a report. Nothing was moved.",
    ))
}

/// The outcome to route by, normalised. It belongs to a claim on a flow; anywhere else it would
/// be silently ignored, so it is refused.
fn outcome_for(is_flow: bool, target: TaskStepState, outcome: Option<&str>) -> Result<Option<String>> {
    let Some(raw) = outcome.filter(|raw| !raw.trim().is_empty()) else {
        return Ok(None);
    };
    if !is_flow {
        return Err(RekallError::illegal(
            "This task's steps carry no routes, so there is no outcome to follow. Claim without one.",
        ));
    }
    if target != TaskStepState::Claimed {
        return Err(RekallError::illegal("An outcome is passed with `claimed`, when the step ends. Nothing was moved."));
    }
    step_link::normalise_outcome(Some(raw)).map(Some)
}

/// What the session saw at the step, kept on the visit it leaves. Like an outcome, it belongs to a
/// claim on a flow, where the next step reads it.
fn report_for(is_flow: bool, target: TaskStepState, report: Option<&str>) -> Result<Option<String>> {
    let Some(text) = text_rule::present(report) else {
        return Ok(None);
    };
    if !is_flow || target != TaskStepState::Claimed {
        return Err(RekallError::illegal(
            "A report is passed with `claimed` on a task whose steps carry routes, for the step the flow goes to next. Nothing was moved.",
        ));
    }
    let kept = text_rule::within(text, step_visit::REPORT_MAX_CHARACTERS, |length| {
        format!("The report is {length} characters; keep it to {}: the failing job, the error and where it points.", step_visit::REPORT_MAX_CHARACTERS)
    })?;
    Ok(Some(kept))
}

#[cfg(test)]
#[path = "../../../tests/unit/flow/service/flow_service_tests.rs"]
mod tests;
