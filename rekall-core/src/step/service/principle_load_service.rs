use rekall_kernel::Result;
use rekall_store::{task, task_step};

use crate::step::model::step_rules::{require_still_to_work, step_to_load_for};
use crate::step::service::step_principle_service::StepPrincipleService;
use crate::step::{LoadedPrinciples, TaskStepService};
use crate::{load, Ctx, Tx};

#[derive(Clone)]
pub struct PrincipleLoadService {
    steps: TaskStepService,
    principles: StepPrincipleService,
}

impl PrincipleLoadService {
    pub fn new(ctx: Ctx, steps: TaskStepService) -> Self {
        let principles = StepPrincipleService::new(ctx);
        Self { steps, principles }
    }

    pub async fn load_in(
        &self,
        tx: &mut Tx,
        task: &task::Model,
        step_ref: Option<&str>,
        names: &[String],
    ) -> Result<LoadedPrinciples> {
        let step = self.step_in(tx, task, step_ref).await?;
        let step_id = step.as_ref().map(|step| step.id);
        let added = self.principles.add_in(tx, task, step_id, names).await?;
        if added.changed && step.is_some() {
            self.steps.publish_in(tx, task.id).await?;
        }
        let step_number = step.map(|step| step.position + 1);
        Ok(LoadedPrinciples { task_anchor: task.anchor(), step_number, changed: added.changed, groups: added.groups })
    }

    async fn step_in(&self, tx: &Tx, task: &task::Model, step_ref: Option<&str>) -> Result<Option<task_step::Model>> {
        let Some(step_ref) = step_ref else {
            return step_to_load_for(&load::steps_of(tx.db(), task.id).await?);
        };
        let step = load::resolve_step(tx.db(), task.id, Some(step_ref)).await?;
        require_still_to_work(&step)?;
        Ok(Some(step))
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/step/service/principle_load_service_tests.rs"]
mod tests;
