//! Which tasks of a project were executed, and which of them still wait to be read into its
//! knowledge base.

use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{knowledge_coverage, task, task_step, wrapup, TaskStatus};
use sea_orm::ConnectionTrait;

use crate::knowledge::{KnowledgeCoverageView, ProjectCoverage};
use crate::load;

pub async fn of_project(db: &impl ConnectionTrait, project_id: Id) -> Result<ProjectCoverage> {
    let mut executed_count = 0;
    let mut waiting = Vec::new();
    for task in repo::task::list_of_project(db, project_id).await? {
        let wrapup = load::wrapup_of(db, task.id).await?;
        if !executed(&task, wrapup.as_ref(), &load::steps_of(db, task.id).await?) {
            continue;
        }
        executed_count += 1;
        if due(wrapup.as_ref(), repo::knowledge_coverage::find_of_task(db, task.id).await?.as_ref()) {
            waiting.push(task);
        }
    }
    waiting.sort_by_key(|task| (task.created_at, task.number));
    let counts = KnowledgeCoverageView { executed: executed_count, covered: executed_count - waiting.len(), due: waiting.len() };
    Ok(ProjectCoverage { counts, due: waiting })
}

/// Work counts as executed once the task is done, has a wrapup, or has a claimed or done step.
fn executed(task: &task::Model, wrapup: Option<&wrapup::Model>, steps: &[task_step::Model]) -> bool {
    task.status == TaskStatus::Done || wrapup.is_some() || steps.iter().any(|step| step.state.complete())
}

/// A read task is due again once its wrapup is written after the read.
fn due(wrapup: Option<&wrapup::Model>, coverage: Option<&knowledge_coverage::Model>) -> bool {
    match coverage {
        None => true,
        Some(coverage) => wrapup.is_some_and(|wrapup| wrapup.updated_at > coverage.covered_at),
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/rule/coverage_rules_tests.rs"]
mod tests;
