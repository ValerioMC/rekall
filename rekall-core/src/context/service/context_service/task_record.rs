//! A task as a record: its checklist, wrapup, notes and commits, the epic it belongs to and the
//! tasks its text names.

use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{project, task};

use crate::component::{names_task, referenced_task_labels, ProjectComponentView};
use crate::connection::ConnectionView;
use crate::context::render::flow::is_flow;
use crate::context::rule::principle_choice::{narrows, steps_counting};
use crate::context::rule::record_fields::task_fields;
use crate::context::{
    choose_principles, CarriedPrinciples, ContextCommitView, ContextRecord, ContextSkillScope, ContextSkillView, DocumentView,
    NamedBy, NamedPrinciples, NamingStep, SessionPurpose, StepConnectionView,
};
use crate::decision::DecisionView;
use crate::dependency::TaskWaitService;
use crate::deviation::DeviationView;
use crate::feedback::FeedbackView;
use crate::step::{StepFlowRows, StepSetNames, TaskStepView};
use crate::task::TaskReferenceView;
use crate::wrapup::{Freshness, WrapupView};
use crate::{load, Tx};

use super::ContextService;

impl ContextService {
    /// The task in full, then each task its description or steps name as `[[task:label]]`.
    pub(super) async fn render_task(&self, tx: &Tx, task: &task::Model, purpose: SessionPurpose) -> Result<ContextRecord> {
        let project = load::project_of(tx.db(), task).await?;
        let siblings = repo::task::list_of_project(tx.db(), project.id).await?;
        let mut record = self.task_record(tx, task, &project, &siblings).await?;
        record.references.insert(0, self.referenced_project(tx, &project, purpose).await?);
        if narrows(purpose, project.auto_commit) {
            record.named_principles = Some(named_principles(tx, task.id, &record.steps).await?);
        }
        if let Some(epic) = epic_of(task, &siblings) {
            record.fields.push((
                "epic".into(),
                format!("belongs to the epic `task:{}` below, and inherits its description and notes.", epic.code),
            ));
            record.references.push(self.inherited_epic(tx, epic, &project, &siblings).await?);
        }
        for referenced in referenced_tasks(&record, task, &siblings) {
            record.references.push(self.referenced_task(tx, referenced, &project, &siblings).await?);
        }
        choose_principles(std::slice::from_mut(&mut record));
        Ok(record)
    }

    /// A task named from another task's text: what it is and where it stands, as background. Its
    /// checklist stays out, so its open steps are never read as the work, and its own references are not followed.
    async fn referenced_task(&self, tx: &Tx, task: &task::Model, project: &project::Model, siblings: &[task::Model]) -> Result<ContextRecord> {
        let full = self.task_record(tx, task, project, siblings).await?;
        let mut fields = full.fields;
        fields.retain(|(name, _)| name != "flow" && name != "drafts");
        fields.push((
            "referenced".into(),
            "named in the text of the task above. Read it as background for that task's work; its own steps are not that work.".into(),
        ));
        Ok(ContextRecord { fields, steps: Vec::new(), step_connections: Vec::new(), skills: Vec::new(), commits: Vec::new(), mockup_review: None, ..full })
    }

    /// The epic a task belongs to: its description and notes in full, as part of that task's brief,
    /// and the tasks gathered under it as anchors.
    async fn inherited_epic(&self, tx: &Tx, epic: &task::Model, project: &project::Model, siblings: &[task::Model]) -> Result<ContextRecord> {
        let full = self.task_record(tx, epic, project, siblings).await?;
        let mut fields = full.fields;
        fields.push((
            "inherited".into(),
            "the epic the task above belongs to. Its description and notes are that task's brief too; the tasks it lists are \
             its siblings, not its work."
                .into(),
        ));
        Ok(ContextRecord { fields, skills: Vec::new(), commits: Vec::new(), wrapup: None, mockup_review: None, ..full })
    }

    async fn task_record(&self, tx: &Tx, task: &task::Model, project: &project::Model, siblings: &[task::Model]) -> Result<ContextRecord> {
        let db = tx.db();
        let flow = StepFlowRows::of_task(db, task.id).await?;
        let named = StepSetNames::of_task(db, task.id).await?;
        let steps: Vec<TaskStepView> =
            load::steps_of(db, task.id).await?.iter().map(|step| TaskStepView::of(step, &flow, &named)).collect::<Result<_>>()?;

        let children: Vec<&task::Model> = siblings.iter().filter(|sibling| sibling.epic_id == Some(task.id)).collect();
        let waits = TaskWaitService::of_task_in(tx, task.id).await?;
        let components = repo::project_component::list_of_project(db, project.id).await?;
        let connections = repo::project_connection::list_of_project(db, project.id).await?;
        let documents = repo::document::documents_of_task(db, task.id).await?;
        let deviations = repo::task_deviation::list_of_task(db, task.id).await?;
        let decisions = repo::task_decision::list_of_task(db, task.id).await?;
        let thread = repo::task_feedback::list_of_task(db, task.id).await?;
        let wrapup = load::wrapup_of(db, task.id).await?.map(|found| WrapupView::of(&found, task, project));
        let wrapup_freshness = match wrapup {
            Some(_) => self.freshness.check_in(tx, task.id).await?,
            None => Freshness::Unknown,
        };
        let mockup_review = self.mockup_reviews.context_view_in(tx, task.id, project.live_preview).await?;
        Ok(ContextRecord {
            kind: if task.is_epic() { "Epic" } else { "Task" }.into(),
            label: task.title.clone(),
            anchor: task.anchor(),
            fields: task_fields(task, &children, &steps, &waits),
            references: Vec::new(),
            related: children.iter().map(|child| child.anchor()).collect(),
            documents: documents.iter().map(DocumentView::of).collect(),
            deviations: deviations.iter().map(|deviation| DeviationView::of(deviation, step_title_at(&steps, deviation.step_number))).collect(),
            decisions: decisions.iter().map(|record| DecisionView::of(record, record.decision.step_number.and_then(|number| step_title_at(&steps, number)))).collect(),
            thread: thread.iter().map(FeedbackView::of).collect(),
            skills: self.skills_of(tx, task, &steps).await?,
            step_connections: self.step_connections_of(tx, project, &steps).await?,
            steps,
            commits: self.commits_of(tx, task).await?,
            wrapup,
            wrapup_freshness,
            components: Vec::new(),
            component_lookup: Some(components.iter().map(ProjectComponentView::of).collect()),
            connection_lookup: connections.iter().map(|(binding, connection)| ConnectionView::of(binding, connection)).collect(),
            task_lookup: siblings.iter().map(TaskReferenceView::of).collect(),
            connections: Vec::new(),
            principles: CarriedPrinciples::default(),
            named_principles: None,
            blueprint: None,
            sections: Vec::new(),
            description: task.description.clone(),
            review_feedback: task.review_feedback.clone(),
            mockup_review,
            diagram: None,
        })
    }

    /// The task's own skills, then its tag's, then those of the steps still to be worked. An
    /// invocation (name and arguments) already listed at a wider scope is not listed again.
    async fn skills_of(&self, tx: &Tx, task: &task::Model, steps: &[TaskStepView]) -> Result<Vec<ContextSkillView>> {
        let assigned = repo::task_skill::list_of_task(tx.db(), task.id).await?;
        let mut skills: Vec<ContextSkillView> = assigned
            .iter()
            .filter(|skill| skill.step_id.is_none())
            .map(|skill| ContextSkillView { name: skill.skill_name.clone(), arguments: skill.arguments.clone(), scope: ContextSkillScope::Task })
            .collect();
        if let Some(tag) = self.tag_of(tx, task).await? {
            for skill in repo::tag_skill::list_of_tag(tx.db(), tag.id).await? {
                skills.push(ContextSkillView { name: skill.skill_name, arguments: skill.arguments, scope: ContextSkillScope::Tag(tag.name.clone()) });
            }
        }
        let mut seen = std::collections::HashSet::new();
        skills.retain(|skill| seen.insert((skill.name.clone(), skill.arguments.clone())));
        for step in steps.iter().filter(|step| !step.state.draft() && !step.state.complete()) {
            for skill in assigned.iter().filter(|skill| skill.step_id == Some(step.id)) {
                if seen.insert((skill.skill_name.clone(), skill.arguments.clone())) {
                    skills.push(ContextSkillView { name: skill.skill_name.clone(), arguments: skill.arguments.clone(), scope: ContextSkillScope::Step(step.title.clone()) });
                }
            }
        }
        Ok(skills)
    }

    /// The connection each step reaches, and the project's bindings of it.
    async fn step_connections_of(&self, tx: &Tx, project: &project::Model, steps: &[TaskStepView]) -> Result<Vec<StepConnectionView>> {
        let mut found = Vec::new();
        for step in steps {
            let Some(connection_id) = step.connection_id else {
                continue;
            };
            let Some(connection) = repo::external_connection::find_by_id(tx.db(), connection_id).await? else {
                continue;
            };
            let bindings = repo::project_connection::list_of_project_connection(tx.db(), project.id, connection_id).await?;
            let bound_as = bindings.into_iter().map(|binding| binding.label).collect();
            found.push(StepConnectionView { step_id: step.id, label: connection.label, bound_as });
        }
        Ok(found)
    }

    async fn tag_of(&self, tx: &Tx, task: &task::Model) -> Result<Option<rekall_store::tag::Model>> {
        match task.tag_id {
            Some(tag_id) => repo::tag::find_by_id(tx.db(), tag_id).await,
            None => Ok(None),
        }
    }

    /// Only the commits the console marked for the context, oldest logged first.
    async fn commits_of(&self, tx: &Tx, task: &task::Model) -> Result<Vec<ContextCommitView>> {
        let references =
            repo::commit_reference::list_in_context_of_task(tx.db(), task.id).await?;
        let mut out = Vec::with_capacity(references.len());
        for reference in &references {
            let step = match reference.step_id {
                Some(step_id) => repo::task_step::find_by_id(tx.db(), step_id).await?,
                None => None,
            };
            out.push(ContextCommitView::of(reference, step.as_ref()));
        }
        Ok(out)
    }
}

async fn named_principles(tx: &Tx, task_id: Id, views: &[TaskStepView]) -> Result<NamedPrinciples> {
    let checklist: Vec<&TaskStepView> = views.iter().filter(|step| !step.state.draft()).collect();
    let names = StepSetNames::of_task(tx.db(), task_id).await?;
    let steps = load::steps_of(tx.db(), task_id).await?;
    let (named, by) = match steps_counting(&steps, is_flow(&checklist)) {
        Some(step_ids) => {
            let naming = naming_steps(&checklist, &step_ids, &names);
            (naming.iter().flat_map(|step| step.named.iter().copied()).collect(), NamedBy::Steps(naming))
        }
        None => (names.named_for(None), NamedBy::Task),
    };
    Ok(NamedPrinciples { named, sets: names.sets().to_vec(), by })
}

fn naming_steps(checklist: &[&TaskStepView], counting: &[Id], names: &StepSetNames) -> Vec<NamingStep> {
    checklist
        .iter()
        .zip(1..)
        .filter(|(step, _)| counting.contains(&step.id))
        .map(|(step, number)| NamingStep { number, title: step.title.clone(), named: names.named_for(Some(step.id)) })
        .collect()
}

/// The other tasks of the project the record's description and checklist name, once each, in the
/// order first named. A reference that names no task is left to the text, which flags it.
fn referenced_tasks<'a>(record: &ContextRecord, task: &task::Model, siblings: &'a [task::Model]) -> Vec<&'a task::Model> {
    let texts = record.description.iter().chain(record.steps.iter().filter(|step| !step.state.draft()).filter_map(|step| step.body_markdown.as_ref()));
    let mut found: Vec<&task::Model> = Vec::new();
    for reference in texts.flat_map(|text| referenced_task_labels(text)) {
        let named = siblings.iter().find(|sibling| names_task(&sibling.code, &sibling.label, &reference) && sibling.id != task.id);
        if let Some(named) = named.filter(|named| found.iter().all(|seen| seen.id != named.id)) {
            found.push(named);
        }
    }
    found
}

/// The title of the step a deviation's number names: its place on the checklist, drafts not counted.
fn step_title_at(steps: &[TaskStepView], step_number: i32) -> Option<String> {
    let index = usize::try_from(step_number).ok()?.checked_sub(1)?;
    steps.iter().filter(|step| !step.state.draft()).nth(index).map(|step| step.title.clone())
}

fn epic_of<'a>(task: &task::Model, siblings: &'a [task::Model]) -> Option<&'a task::Model> {
    let epic_id = task.epic_id?;
    siblings.iter().find(|sibling| sibling.id == epic_id)
}
