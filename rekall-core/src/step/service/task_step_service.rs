use rekall_kernel::{Id, RekallError, Result};
use rekall_store::task_step;
use rekall_store::TaskStepState;
use rekall_store::repository as repo;
use rekall_store::task;
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::preview::MockupReviewService;
use crate::step::model::step_rules::{apply_draft, awaits_acceptance, require_names_changeable, require_unstarted, titled, validated_body, validated_guide, validated_title};
use crate::step::service::step_principle_service::StepPrincipleService;
use crate::step::{
    ClaimDecision, NewStep, ReviewOutcome, Staging, StepEdit, StepFlowRows, StepRewrite, StepSetNames, StepStreamEvent, TaskStepView,
    UnstartedStepsView,
};
use crate::timeentry::TimeEntryService;
use crate::{in_read, in_write, load, Ctx, Tx};

use crate::step::{Proposed, Removed};

/// Drafts a session may leave on one task before a person has promoted or deleted some.
pub const PROPOSED_DRAFTS_MAX: usize = 20;

#[derive(Clone)]
pub struct TaskStepService {
    ctx: Ctx,
    time_entries: TimeEntryService,
    mockup_reviews: MockupReviewService,
    principles: StepPrincipleService,
}

impl TaskStepService {
    pub fn new(ctx: Ctx, time_entries: TimeEntryService) -> Self {
        let mockup_reviews = MockupReviewService::new(ctx.clone());
        let principles = StepPrincipleService::new(ctx.clone());
        Self { ctx, time_entries, mockup_reviews, principles }
    }

    pub async fn find_all(&self) -> Result<Vec<TaskStepView>> {
        in_read!(&self.ctx, |tx| {
            let steps = repo::task_step::list_all_in_order(tx.db()).await?;
            let flow = StepFlowRows::of_every_task(tx.db()).await?;
            let named = StepSetNames::of_every_task(tx.db()).await?;
            steps.iter().map(|step| TaskStepView::of(step, &flow, &named)).collect::<Result<Vec<_>>>()
        })
    }

    pub async fn find_by_task(&self, task_id: Id) -> Result<Vec<TaskStepView>> {
        in_read!(&self.ctx, |tx| self.find_by_task_in(&mut tx, task_id).await)
    }

    pub async fn find_by_task_in(&self, tx: &mut Tx, task_id: Id) -> Result<Vec<TaskStepView>> {
        let steps = load::steps_of(tx.db(), task_id).await?;
        let flow = StepFlowRows::of_task(tx.db(), task_id).await?;
        let named = StepSetNames::of_task(tx.db(), task_id).await?;
        steps.iter().map(|step| TaskStepView::of(step, &flow, &named)).collect()
    }

    pub async fn add(&self, task_id: Id, step: NewStep<'_>) -> Result<TaskStepView> {
        in_write!(&self.ctx, |tx| self.add_in(&mut tx, task_id, step).await)
    }

    pub async fn add_in(&self, tx: &mut Tx, task_id: Id, step: NewStep<'_>) -> Result<TaskStepView> {
        self.insert_in(tx, task_id, step, TaskStepState::Draft).await
    }

    /// Adds a step already promoted to work, for a task the console starts a session on as soon
    /// as it exists: a draft there would leave that session with nothing it may work.
    pub async fn add_open_in(&self, tx: &mut Tx, task_id: Id, step: NewStep<'_>) -> Result<TaskStepView> {
        self.insert_in(tx, task_id, step, TaskStepState::Open).await
    }

    async fn insert_in(&self, tx: &mut Tx, task_id: Id, new_step: NewStep<'_>, state: TaskStepState) -> Result<TaskStepView> {
        let task = load::task_or_unknown(tx.db(), task_id).await?;
        task.require_workable("holds no steps")?;
        let siblings = load::steps_of(tx.db(), task_id).await?;
        let mut step = task_step::Model::new(task_id, validated_title(new_step.title)?, siblings.len() as i32, self.ctx.now());
        step.mark_state(state);
        step.starts_session = new_step.starts_session;
        if step.opens_session() {
            step.session_provider = task.last_work_provider;
        }
        step.guide_markdown = validated_guide(new_step.guide_markdown)?;
        step.body_markdown = validated_body(new_step.body_markdown)?;
        step.validate()?;
        let saved = step.into_active_model().insert(tx.db()).await?;
        if let Some(names) = new_step.principles {
            self.principles.save_in(tx, &task, saved.id, names).await?;
        }
        let view = self.view_in(tx, &saved).await?;
        self.publish_in(tx, task_id).await?;
        Ok(view)
    }

    /// Adds a step a session writes at the tail: open and ready to work, or as a draft that stays
    /// off the checklist a session reads until a person promotes it in the console. A title the
    /// task already has, in any state, is refused, so a plan run twice does not double the shelf;
    /// so is a draft past the cap.
    pub async fn propose(
        &self,
        project_label: Option<&str>,
        task_label: &str,
        step: NewStep<'_>,
        staging: Staging,
    ) -> Result<Proposed> {
        in_write!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            let wanted = validated_title(step.title)?;
            let siblings = load::steps_of(tx.db(), task.id).await?;
            if let Some(existing) = titled(&siblings, &wanted) {
                return Err(RekallError::illegal(format!(
                    "This task already has a step titled '{}' ({}). Nothing was added.",
                    existing.title,
                    existing.state.name().to_lowercase()
                )));
            }
            let drafts = siblings.iter().filter(|step| step.state == TaskStepState::Draft).count();
            if staging == Staging::Draft && drafts >= PROPOSED_DRAFTS_MAX {
                return Err(RekallError::illegal(format!(
                    "This task already holds {drafts} drafts, the most a session may leave. A person has to promote \
                     or delete some in the console first."
                )));
            }
            if step.principles.is_none() {
                self.require_principles_named_in(&tx, task.project_id, &[&wanted]).await?;
            }
            let added = self.insert_in(&mut tx, task.id, NewStep { title: Some(&wanted), ..step }, TaskStepState::Draft).await?;
            if staging == Staging::Ready {
                self.release_in(&tx, added.id).await?;
                self.publish_in(&mut tx, task.id).await?;
            }
            let step = self.view_in(&tx, &self.require(&tx, added.id).await?).await?;
            let waiting = if staging == Staging::Draft { drafts + 1 } else { drafts };
            Ok(Proposed { step, draft_count: waiting })
        })
    }

    pub async fn require_principles_named_in(&self, tx: &Tx, project_id: Id, unnamed: &[&str]) -> Result<()> {
        self.principles.require_named_in(tx, project_id, unnamed).await
    }

    /// Promotes every draft of a task to open inside a transaction the caller holds, which also
    /// publishes. For a task whose steps were written by its own creation, not left to review.
    pub async fn release_drafts_in(&self, tx: &Tx, task_id: Id) -> Result<()> {
        for draft in load::steps_of(tx.db(), task_id).await?.into_iter().filter(|step| step.state.draft()) {
            self.open_in(tx, draft).await?;
        }
        Ok(())
    }

    /// Promotes one draft to open and keeps the drafts left behind it at the tail.
    async fn release_in(&self, tx: &Tx, id: Id) -> Result<()> {
        let draft = self.require(tx, id).await?;
        let task_id = draft.task_id;
        self.open_in(tx, draft).await?;
        let ordered = load::steps_of(tx.db(), task_id).await?;
        self.settle_drafts_at_tail(tx, ordered).await
    }

    async fn open_in(&self, tx: &Tx, before: task_step::Model) -> Result<task_step::Model> {
        let mut step = before.clone();
        step.mark_state(TaskStepState::Open);
        repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await
    }

    /// The task's draft and open steps as stored: what a session may still reword.
    pub async fn read_unstarted(&self, project_label: Option<&str>, task_label: &str) -> Result<UnstartedStepsView> {
        in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            let checklist = self.find_by_task_in(&mut tx, task.id).await?;
            Ok::<_, RekallError>(UnstartedStepsView::of(task.anchor(), checklist))
        })
    }

    /// A session's rewording of one draft or open step. A part not given stays, and so does
    /// everything else on the step.
    pub async fn rewrite(
        &self,
        project_label: Option<&str>,
        task_label: &str,
        step_ref: Option<&str>,
        rewrite: StepRewrite<'_>,
    ) -> Result<TaskStepView> {
        if rewrite.changes_nothing() {
            return Err(RekallError::illegal("Give a new title, guide, detail or principles. Nothing was changed."));
        }
        in_write!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            let before = load::resolve_step(tx.db(), task.id, step_ref).await?;
            require_unstarted(&before)?;
            let mut step = before.clone();
            if rewrite.title.is_some() {
                step.title = self.free_title_in(&tx, &before, rewrite.title).await?;
            }
            if rewrite.guide_markdown.is_some() {
                step.guide_markdown = validated_guide(rewrite.guide_markdown)?;
            }
            if rewrite.body_markdown.is_some() {
                step.body_markdown = validated_body(rewrite.body_markdown)?;
            }
            let saved = repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await?;
            if let Some(names) = rewrite.principles {
                self.principles.save_in(&tx, &task, saved.id, names).await?;
            }
            let view = self.view_in(&tx, &saved).await?;
            self.publish_in(&mut tx, task.id).await?;
            Ok(view)
        })
    }

    /// The new title of `step`, refused when another step of its task carries it.
    async fn free_title_in(&self, tx: &Tx, step: &task_step::Model, title: Option<&str>) -> Result<String> {
        let wanted = validated_title(title)?;
        let mut siblings = load::steps_of(tx.db(), step.task_id).await?;
        siblings.retain(|sibling| sibling.id != step.id);
        match titled(&siblings, &wanted) {
            Some(taken) => Err(RekallError::illegal(format!("This task already has a step titled '{}'. Nothing was changed.", taken.title))),
            None => Ok(wanted),
        }
    }

    /// A console edit. Ticking a claimed step done accepts the claim, which also stops the task's
    /// timer; ticking an open step by hand leaves it running.
    pub async fn edit(&self, id: Id, edit: StepEdit<'_>) -> Result<TaskStepView> {
        let StepEdit { title, guide_markdown, body_markdown, done, draft, principles } = edit;
        in_write!(&self.ctx, |tx| {
            let before = self.require(&tx, id).await?;
            if principles.is_some() {
                require_names_changeable(&before)?;
            }
            let mut step = before.clone();
            if title.is_some() {
                step.title = validated_title(title)?;
            }
            if guide_markdown.is_some() {
                step.guide_markdown = validated_guide(guide_markdown)?;
            }
            if body_markdown.is_some() {
                step.body_markdown = validated_body(body_markdown)?;
            }
            if let Some(draft) = draft {
                apply_draft(&mut step, draft)?;
            }
            if let Some(done) = done {
                step.mark_state(if done { TaskStepState::Done } else { TaskStepState::Open });
            }
            let task_id = step.task_id;
            let accepts_claim = before.state == TaskStepState::Claimed && step.state == TaskStepState::Done;
            repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await?;
            if let Some(names) = principles {
                let task = load::task_or_unknown(tx.db(), task_id).await?;
                self.principles.save_in(&tx, &task, id, names).await?;
            }
            if accepts_claim {
                self.time_entries.stop_if_running_in(&mut tx, task_id).await?;
            }
            if draft.is_some() {
                let ordered = load::steps_of(tx.db(), task_id).await?;
                self.settle_drafts_at_tail(&tx, ordered).await?;
            }
            let saved = self.view_in(&tx, &self.require(&tx, id).await?).await?;
            self.publish_in(&mut tx, task_id).await?;
            Ok(saved)
        })
    }

    /// Accepts every step past draft that is not done yet, inside a transaction the caller holds,
    /// and publishes the checklist when one moved. A draft stays: a person is still wording it.
    pub async fn accept_all_in(&self, tx: &mut Tx, task_id: Id) -> Result<()> {
        let mut accepted_any = false;
        for before in load::steps_of(tx.db(), task_id).await?.into_iter().filter(awaits_acceptance) {
            let mut step = before.clone();
            step.mark_state(TaskStepState::Done);
            repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await?;
            accepted_any = true;
        }
        if accepted_any {
            self.publish_in(tx, task_id).await?;
        }
        Ok(())
    }

    /// Accepts every claimed step of the checklist together, once none is left open or running.
    pub async fn accept_claimed_in(&self, tx: &mut Tx, task_id: Id) -> Result<()> {
        let steps = load::steps_of(tx.db(), task_id).await?;
        if !steps.iter().any(|step| step.state == TaskStepState::Claimed) {
            return Err(RekallError::illegal("No step of this task is claimed, so there is nothing to accept."));
        }
        if steps.iter().any(|step| matches!(step.state, TaskStepState::Open | TaskStepState::Running)) {
            return Err(RekallError::illegal("The task is accepted once every step is claimed: some are still open or running."));
        }
        self.time_entries.stop_if_running_in(tx, task_id).await?;
        self.accept_all_in(tx, task_id).await
    }

    /// Sends a claimed step back for another pass: what it was worked from is kept as a pass and
    /// the detail is left empty for the feedback. Only the console does this; no MCP tool can.
    pub async fn send_back(&self, id: Id) -> Result<TaskStepView> {
        in_write!(&self.ctx, |tx| {
            let before = self.require(&tx, id).await?;
            let mut step = before.clone();
            step.send_back(self.ctx.now())?;
            self.save_review_in(&mut tx, &before, step).await
        })
    }

    pub async fn decide_claim(&self, id: Id, decision: ClaimDecision) -> Result<TaskStepView> {
        in_write!(&self.ctx, |tx| {
            let before = self.require(&tx, id).await?;
            decision.check(before.state, before.updated_at)?;
            let mut step = before.clone();
            match decision {
                ClaimDecision::Accept { .. } => {
                    step.mark_state(TaskStepState::Done);
                    self.time_entries.stop_if_running_in(&mut tx, step.task_id).await?;
                }
                ClaimDecision::SendBack { feedback, .. } => {
                    step.send_back(self.ctx.now())?;
                    step.body_markdown = validated_body(feedback.as_deref())?;
                }
                ClaimDecision::Undo { outcome, claimed_at, running_at, .. } => {
                    if outcome == ReviewOutcome::SentBack {
                        step.restore_sent_back_detail()?;
                    }
                    step.mark_state(TaskStepState::Claimed);
                    step.claimed_at = claimed_at;
                    step.running_at = running_at;
                }
            }
            self.save_review_in(&mut tx, &before, step).await
        })
    }

    async fn save_review_in(&self, tx: &mut Tx, before: &task_step::Model, step: task_step::Model) -> Result<TaskStepView> {
        let saved = repo::update_if_changed(tx.db(), before, step, self.ctx.now()).await?;
        let view = self.view_in(tx, &saved).await?;
        self.publish_in(tx, saved.task_id).await?;
        Ok(view)
    }

    pub async fn transition(
        &self,
        project_label: Option<&str>,
        task_label: &str,
        step_ref: Option<&str>,
        target: TaskStepState,
    ) -> Result<TaskStepView> {
        in_write!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            let saved = self.transition_in(&tx, &task, step_ref, target).await?;
            let view = self.view_in(&tx, &saved).await?;
            self.publish_in(&mut tx, task.id).await?;
            Ok(view)
        })
    }

    /// The move a session asks for, without announcing it: the caller publishes once its own
    /// writes are in. `DONE` and drafts are refused, and so is a step already accepted.
    pub async fn transition_in(
        &self,
        tx: &Tx,
        task: &task::Model,
        step_ref: Option<&str>,
        target: TaskStepState,
    ) -> Result<task_step::Model> {
        if target == TaskStepState::Done {
            return Err(RekallError::illegal(
                "A step is marked done in the console, by the person who reviewed the work. \
                 A session can take it as far as `claimed`.",
            ));
        }
        let before = load::resolve_step(tx.db(), task.id, step_ref).await?;
        if before.state == TaskStepState::Draft {
            return Err(RekallError::illegal(format!(
                "'{}' is still a draft. It is promoted to a workable step in the console, not from a session.",
                before.title
            )));
        }
        if before.state == TaskStepState::Done {
            return Err(RekallError::illegal(format!(
                "'{}' is already done. Reopen it in the console if that was wrong.",
                before.title
            )));
        }
        self.mockup_reviews.require_step_transition_in(tx, task, before.id, target).await?;
        let mut step = before.clone();
        step.mark_state(target);
        repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await
    }

    /// Approves the step a session just claimed when its project approves claims by itself, as
    /// ticking it in the console would. Any other step is returned as it is.
    pub async fn approve_claim_in(&self, tx: &Tx, task: &task::Model, claimed: task_step::Model) -> Result<task_step::Model> {
        let project = load::project_of(tx.db(), task).await?;
        if !project.auto_approve_steps {
            return Ok(claimed);
        }
        let mut step = claimed.clone();
        step.mark_state(TaskStepState::Done);
        repo::update_if_changed(tx.db(), &claimed, step, self.ctx.now()).await
    }

    /// A route arriving at a step: finished work there opens again for another pass. A draft is
    /// refused, since a person has not released it.
    pub async fn reopen_for_route_in(&self, tx: &Tx, step_id: Id) -> Result<task_step::Model> {
        let before = repo::task_step::require(tx.db(), step_id).await?;
        if before.state == TaskStepState::Draft {
            return Err(RekallError::illegal(format!(
                "The route leads to '{}', which is still a draft. Promote it in the console before the flow can reach it.",
                before.title
            )));
        }
        if !before.state.complete() {
            return Ok(before);
        }
        let mut step = before.clone();
        step.mark_state(TaskStepState::Open);
        repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await
    }

    /// Drops every `RUNNING` step of a task back to `OPEN`, for a session that ended without
    /// claiming it. Publishes the checklist only when a step moved.
    pub async fn release_all_running(&self, task_id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            let running: Vec<_> = load::steps_of(tx.db(), task_id).await?.into_iter().filter(|step| step.state.running()).collect();
            if running.is_empty() {
                return Ok::<_, RekallError>(());
            }
            for before in running {
                self.open_in(&tx, before).await?;
            }
            self.publish_in(&mut tx, task_id).await
        })
    }

    pub async fn move_to(&self, id: Id, position: i32) -> Result<Vec<TaskStepView>> {
        in_write!(&self.ctx, |tx| {
            let step = self.require(&tx, id).await?;
            let task_id = step.task_id;
            let mut ordered = load::steps_of(tx.db(), task_id).await?;
            ordered.retain(|candidate| candidate.id != id);
            let at = position.clamp(0, ordered.len() as i32) as usize;
            ordered.insert(at, step);
            self.settle_drafts_at_tail(&tx, ordered).await?;
            let settled = self.find_by_task_in(&mut tx, task_id).await?;
            self.publish_in(&mut tx, task_id).await?;
            Ok(settled)
        })
    }

    pub async fn delete(&self, id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            if let Some(step) = repo::task_step::find_by_id(tx.db(), id).await? {
                self.delete_in(&tx, &step).await?;
                self.publish_in(&mut tx, step.task_id).await?;
            }
            Ok::<_, RekallError>(())
        })
    }

    /// A session's delete of one step it has not started: a draft or an open step. A step that is
    /// running, claimed or done carries a run or a review, which only the console may discard.
    pub async fn remove(&self, project_label: Option<&str>, task_label: &str, step_ref: Option<&str>) -> Result<Removed> {
        in_write!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            let step = load::resolve_step(tx.db(), task.id, step_ref).await?;
            require_unstarted(&step)?;
            self.delete_in(&tx, &step).await?;
            self.publish_in(&mut tx, task.id).await?;
            let remaining = load::steps_of(tx.db(), task.id).await?.len();
            Ok(Removed { title: step.title, remaining })
        })
    }

    /// Deletes every draft and open step of a task inside a transaction the caller holds, which
    /// also publishes. Answers how many it removed; started, claimed and done steps stay.
    pub async fn clear_unstarted_in(&self, tx: &Tx, task_id: Id) -> Result<usize> {
        let unstarted: Vec<_> = load::steps_of(tx.db(), task_id).await?.into_iter().filter(|step| step.state.unstarted()).collect();
        for step in &unstarted {
            task_step::Entity::delete_by_id(step.id).exec(tx.db()).await?;
        }
        let remaining = load::steps_of(tx.db(), task_id).await?;
        self.renumber(tx, remaining).await?;
        Ok(unstarted.len())
    }

    async fn delete_in(&self, tx: &Tx, step: &task_step::Model) -> Result<()> {
        task_step::Entity::delete_by_id(step.id).exec(tx.db()).await?;
        let remaining = load::steps_of(tx.db(), step.task_id).await?;
        self.renumber(tx, remaining).await?;
        Ok(())
    }

    /// Keep every draft after every non-draft, the order within each group kept, and renumber.
    async fn settle_drafts_at_tail(&self, tx: &Tx, ordered: Vec<task_step::Model>) -> Result<()> {
        let (drafts, work): (Vec<_>, Vec<_>) = ordered.into_iter().partition(|step| step.state.draft());
        let mut settled = work;
        settled.extend(drafts);
        self.renumber(tx, settled).await?;
        Ok(())
    }

    /// Dense positions from zero. Only a step whose position actually moves is written and stamped.
    async fn renumber(&self, tx: &Tx, ordered: Vec<task_step::Model>) -> Result<Vec<task_step::Model>> {
        let mut out = Vec::with_capacity(ordered.len());
        for (at, before) in ordered.into_iter().enumerate() {
            let mut step = before.clone();
            step.position = at as i32;
            out.push(repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await?);
        }
        Ok(out)
    }

    /// Announces the task's whole checklist once the transaction commits. Route and visit writes
    /// call it too, since both travel on the step views.
    pub async fn publish_in(&self, tx: &mut Tx, task_id: Id) -> Result<()> {
        let current = self.find_by_task_in(tx, task_id).await?;
        tx.publish(StepStreamEvent { task_id, steps: current });
        Ok(())
    }

    pub async fn view_in(&self, tx: &Tx, step: &task_step::Model) -> Result<TaskStepView> {
        let flow = StepFlowRows::of_task(tx.db(), step.task_id).await?;
        let named = StepSetNames::of_task(tx.db(), step.task_id).await?;
        TaskStepView::of(step, &flow, &named)
    }

    async fn require(&self, tx: &Tx, id: Id) -> Result<task_step::Model> {
        repo::task_step::find_by_id(tx.db(), id)
            .await?
            .ok_or_else(|| RekallError::unknown_anchor(format!("No step with id {id}")))
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/step/service/task_step_service_tests.rs"]
mod tests;
