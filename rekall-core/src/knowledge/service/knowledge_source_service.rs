use rekall_kernel::{RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{project, task, task_step, TaskStepState};
use sea_orm::ConnectionTrait;

use crate::decision::DecisionService;
use crate::deviation::{step_at, DeviationView};
use crate::knowledge::rule::coverage_rules;
use crate::knowledge::{
    DueTaskView, KnowledgeBaseView, KnowledgeChangeView, ProjectKnowledgeView, SourceCommitView, SourceNoteView, SourceStepView,
    TaskKnowledgeView, TaskSourcesView,
};
use crate::section::{CoordinateView, ProjectSectionView, SectionContextView};
use crate::{in_read, load, Ctx, ProjectRef, Tx};

/// How many due tasks one read of a project lists: the most a scan takes in one batch.
const DUE_LISTED_MAX: usize = 5;

/// Reads what a writer of knowledge works from: a task's own record, finished steps in full, beside
/// what the project's knowledge base already says. It writes nothing.
#[derive(Clone)]
pub struct KnowledgeSourceService {
    ctx: Ctx,
    decisions: DecisionService,
}

impl KnowledgeSourceService {
    pub fn new(ctx: Ctx) -> Self {
        Self { decisions: DecisionService::new(ctx.clone()), ctx }
    }

    /// `step` names one step by its number or exact title and narrows the sources to it.
    pub async fn read_task(&self, project_ref: Option<&ProjectRef>, task_code: &str, step: Option<&str>) -> Result<TaskKnowledgeView> {
        in_read!(&self.ctx, |tx| {
            let task = load::resolve_task(tx.db(), project_ref.map(|reference| reference.label.as_str()), task_code).await?;
            let project = load::project_of(tx.db(), &task).await?;
            Ok::<_, RekallError>(TaskKnowledgeView {
                task: self.sources_of(&tx, &task, step).await?,
                base: base_of(tx.db(), &project).await?,
            })
        })
    }

    /// The project's scan: counts, the next due tasks oldest first and what is known already.
    pub async fn read_project(&self, project_ref: &ProjectRef) -> Result<ProjectKnowledgeView> {
        in_read!(&self.ctx, |tx| {
            let project = load::resolve_project(tx.db(), project_ref).await?;
            let coverage = coverage_rules::of_project(tx.db(), project.id).await?;
            let mut next_due = Vec::with_capacity(DUE_LISTED_MAX);
            for task in coverage.due.iter().take(DUE_LISTED_MAX) {
                let characters = self.sources_of(&tx, task, None).await?.characters();
                next_due.push(DueTaskView { code: task.code.clone(), title: task.title.clone(), characters });
            }
            Ok::<_, RekallError>(ProjectKnowledgeView { coverage: coverage.counts, next_due, base: base_of(tx.db(), &project).await? })
        })
    }

    async fn sources_of(&self, tx: &Tx, task: &task::Model, step: Option<&str>) -> Result<TaskSourcesView> {
        let steps = load::steps_of(tx.db(), task.id).await?;
        let scope = match step {
            Some(reference) => Some(planned_number(tx.db(), task, &steps, reference).await?),
            None => None,
        };
        let in_scope = |number: i32| scope.is_none_or(|wanted| wanted == number);
        let mut decisions = self.decisions.list_in(tx, task.id).await?;
        decisions.retain(|decision| decision.step_number.is_none_or(in_scope));
        let deviations = repo::task_deviation::list_of_task(tx.db(), task.id).await?;
        let notes = repo::document::documents_of_task(tx.db(), task.id).await?;
        Ok(TaskSourcesView {
            code: task.code.clone(),
            anchor: task.anchor(),
            title: task.title.clone(),
            status: task.status,
            step_number: scope,
            description: task.description.clone(),
            steps: checklist(&steps).filter(|(number, _)| in_scope(*number)).map(|(number, step)| source_step(number, step)).collect(),
            wrapup: load::wrapup_of(tx.db(), task.id).await?.map(|wrapup| wrapup.body_markdown),
            notes: notes.iter().map(SourceNoteView::of).collect(),
            decisions,
            deviations: deviations
                .iter()
                .filter(|deviation| in_scope(deviation.step_number))
                .map(|deviation| DeviationView::of(deviation, step_at(&steps, deviation.step_number).map(|step| step.title.clone())))
                .collect(),
            commits: commits_of(tx.db(), task, &steps, scope).await?,
        })
    }
}

/// The steps on the checklist with their numbers; a draft is not on it yet.
fn checklist(steps: &[task_step::Model]) -> impl Iterator<Item = (i32, &task_step::Model)> {
    (1..).zip(steps.iter().filter(|step| step.state != TaskStepState::Draft))
}

async fn planned_number(db: &impl ConnectionTrait, task: &task::Model, steps: &[task_step::Model], reference: &str) -> Result<i32> {
    let wanted = load::resolve_step(db, task.id, Some(reference)).await?;
    checklist(steps)
        .find(|(_, step)| step.id == wanted.id)
        .map(|(number, _)| number)
        .ok_or_else(|| RekallError::illegal(format!("'{}' is a draft, not a step of the checklist yet.", wanted.title)))
}

fn source_step(number: i32, step: &task_step::Model) -> SourceStepView {
    SourceStepView { number, title: step.title.clone(), state: step.state, guide_markdown: step.guide_markdown.clone(), body_markdown: step.body_markdown.clone() }
}

async fn commits_of(db: &impl ConnectionTrait, task: &task::Model, steps: &[task_step::Model], scope: Option<i32>) -> Result<Vec<SourceCommitView>> {
    let mut references = repo::commit_reference::list_of_task(db, task.id).await?;
    references.sort_by_key(|reference| reference.created_at);
    Ok(references
        .into_iter()
        .map(|reference| SourceCommitView {
            step_number: checklist(steps).find(|(_, step)| Some(step.id) == reference.step_id).map(|(number, _)| number),
            commit_hash: reference.commit_hash,
            subject: reference.comment,
        })
        .filter(|commit| scope.is_none_or(|wanted| commit.step_number == Some(wanted)))
        .collect())
}

async fn base_of(db: &impl ConnectionTrait, project: &project::Model) -> Result<KnowledgeBaseView> {
    let areas = repo::section_context::list_of_project(db, project.id).await?;
    let pages = repo::project_section::list_of_project(db, project.id).await?;
    let entries = repo::section_coordinate::list_of_project(db, project.id).await?;
    let components = repo::project_component::list_of_project(db, project.id).await?;
    let waiting = repo::knowledge_change::list_pending_of_project(db, project.id).await?;
    Ok(KnowledgeBaseView {
        project_anchor: project.anchor(),
        areas: areas.iter().map(SectionContextView::of).collect(),
        pages: pages.iter().map(ProjectSectionView::of).collect(),
        entries: CoordinateView::of_rows(db, project.id, entries).await?,
        components: components.into_iter().map(|component| component.name).collect(),
        waiting: waiting.iter().map(KnowledgeChangeView::of).collect(),
    })
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/service/knowledge_source_service_tests.rs"]
mod tests;
