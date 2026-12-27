use rekall_kernel::Result;

use crate::step::{LoadedPrinciples, PrincipleLoadService};
use crate::task::TaskStreamEvent;
use crate::{in_write, load, Ctx};

#[derive(Clone)]
pub struct TaskPrincipleService {
    ctx: Ctx,
    loads: PrincipleLoadService,
}

impl TaskPrincipleService {
    pub fn new(ctx: Ctx, loads: PrincipleLoadService) -> Self {
        Self { ctx, loads }
    }

    pub async fn load(
        &self,
        project_label: Option<&str>,
        task_label: &str,
        step_ref: Option<&str>,
        names: &[String],
    ) -> Result<LoadedPrinciples> {
        in_write!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_label, task_label).await?;
            let loaded = self.loads.load_in(&mut tx, &task, step_ref, names).await?;
            if loaded.changed && loaded.step_number.is_none() {
                tx.publish(TaskStreamEvent { task_id: task.id, project_id: task.project_id });
            }
            Ok(loaded)
        })
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/task/service/task_principle_service_tests.rs"]
mod tests;
