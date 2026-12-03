//! What a step is tied to besides its text: the session it opens and the connection it reaches.

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{task_step, SessionProvider};

use crate::step::{TaskStepService, TaskStepView};
use crate::{in_write, Ctx, Tx};

/// Writes only the bindings of a step, on top of the checklist `TaskStepService` keeps.
#[derive(Clone)]
pub struct StepBindingService {
    ctx: Ctx,
    steps: TaskStepService,
}

impl StepBindingService {
    pub fn new(ctx: Ctx, steps: TaskStepService) -> Self {
        Self { ctx, steps }
    }

    /// Makes the step open a fresh session, or join the one running. Answers the task's whole
    /// checklist, because the sessions group the steps around it.
    pub async fn begin_session(&self, id: Id, starts_session: bool) -> Result<Vec<TaskStepView>> {
        in_write!(&self.ctx, |tx| {
            let saved = self.begin_session_in(&tx, id, starts_session).await?;
            self.steps.publish_in(&mut tx, saved.task_id).await?;
            self.steps.find_by_task_in(&mut tx, saved.task_id).await
        })
    }

    /// A step cut into a new session starts on the provider of the session it was cut from; one
    /// that joins the session above drops its own.
    pub async fn begin_session_in(&self, tx: &Tx, id: Id, starts_session: bool) -> Result<task_step::Model> {
        let before = repo::task_step::require(tx.db(), id).await?;
        let session_provider = self.provider_after_binding(tx, &before, starts_session).await?;
        let step = task_step::Model { starts_session, session_provider, ..before.clone() };
        repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await
    }

    /// Chooses the provider the session opened by this step runs on. Answers the task's whole checklist.
    pub async fn choose_session_provider(&self, id: Id, provider: SessionProvider) -> Result<Vec<TaskStepView>> {
        in_write!(&self.ctx, |tx| {
            let saved = self.choose_session_provider_in(&tx, id, provider).await?;
            self.steps.publish_in(&mut tx, saved.task_id).await?;
            self.steps.find_by_task_in(&mut tx, saved.task_id).await
        })
    }

    pub async fn choose_session_provider_in(&self, tx: &Tx, id: Id, provider: SessionProvider) -> Result<task_step::Model> {
        let before = repo::task_step::require(tx.db(), id).await?;
        let checklist = repo::task_step::list_of_task(tx.db(), before.task_id).await?;
        refuse_unless_unstarted_opener(&before, &checklist)?;
        let step = task_step::Model { session_provider: Some(provider), ..before.clone() };
        repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await
    }

    /// Sets the connection the step reaches, as a deployment graph laid on the task says.
    pub async fn reach_connection_in(&self, tx: &Tx, id: Id, connection_id: Option<Id>) -> Result<task_step::Model> {
        let before = repo::task_step::require(tx.db(), id).await?;
        let step = task_step::Model { connection_id, ..before.clone() };
        repo::update_if_changed(tx.db(), &before, step, self.ctx.now()).await
    }

    async fn provider_after_binding(&self, tx: &Tx, step: &task_step::Model, starts_session: bool) -> Result<Option<SessionProvider>> {
        if step.position == 0 || step.starts_session == starts_session {
            return Ok(step.session_provider);
        }
        if !starts_session {
            return Ok(None);
        }
        let checklist = repo::task_step::list_of_task(tx.db(), step.task_id).await?;
        Ok(session_of(&checklist, step.id).first().and_then(|opener| opener.session_provider))
    }
}

fn refuse_unless_unstarted_opener(step: &task_step::Model, checklist: &[task_step::Model]) -> Result<()> {
    if !step.opens_session() {
        return Err(RekallError::illegal(format!(
            "'{}' joins the session above; choose the provider on the step that opens the session.",
            step.title
        )));
    }
    if session_of(checklist, step.id).iter().any(|member| !member.state.unstarted()) {
        return Err(RekallError::illegal(format!(
            "The session of '{}' has started; it keeps its provider once a step has run.",
            step.title
        )));
    }
    Ok(())
}

fn session_of(checklist: &[task_step::Model], member_id: Id) -> &[task_step::Model] {
    let member_index = checklist.iter().position(|step| step.id == member_id).unwrap_or(0);
    let opening = checklist[..=member_index].iter().rposition(task_step::Model::opens_session).unwrap_or(0);
    let closing = checklist[member_index + 1..].iter().position(task_step::Model::opens_session).map_or(checklist.len(), |gap| member_index + 1 + gap);
    &checklist[opening..closing]
}

#[cfg(test)]
#[path = "../../../tests/unit/step/service/step_binding_service_tests.rs"]
mod tests;
