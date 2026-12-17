//! Resolves anchors and walks the associations: up to the parent records in full with their
//! notes, down to the children as anchors only, and a task's wrapup and steps in full.

use std::sync::LazyLock;

use regex::Regex;
use rekall_kernel::{jstr, Id, InternalFailure, RekallError, Result};
use rekall_store::document::ANCHOR_ID_LENGTH;
use rekall_diagram::DocumentCodec;
use rekall_store::{company, diagram, project, task, TaskStatus, TaskStepState};
use rekall_store::repository as repo;

use crate::context::{AnchorEntity, ContextCommitView, ContextDiagramView, ContextRecord, ContextRenderer, ContextSkillScope, ContextSkillView, DocumentView, StepConnectionView};
use crate::component::{names_task, referenced_task_labels, ProjectComponentView};
use crate::connection::ConnectionView;
use crate::dependency::{TaskWait, TaskWaitService};
use crate::decision::{DecisionService, DecisionView};
use crate::diagram::{DiagramDriftService, DiagramService};
use crate::commit::GitRepositoryInspector;
use crate::deviation::DeviationView;
use crate::feedback::FeedbackView;
use crate::preview::MockupReviewService;
use crate::profile::{DeveloperProfileService, DeveloperProfileView};
use crate::step::{flow_entry, StepFlowRows, TaskStepView};
use crate::task::TaskReferenceView;
use crate::wrapup::{Freshness, WrapupFreshnessService, WrapupView};
use crate::{in_read, load, Ctx, Tx};

#[derive(Clone)]
pub struct ContextService {
    ctx: Ctx,
    freshness: WrapupFreshnessService,
    decisions: DecisionService,
    developer: DeveloperProfileService,
    drift: DiagramDriftService,
    mockup_reviews: MockupReviewService,
}

impl ContextService {
    pub fn new(ctx: Ctx) -> Self {
        Self {
            freshness: WrapupFreshnessService::new(ctx.clone()),
            decisions: DecisionService::new(ctx.clone()),
            developer: DeveloperProfileService::new(ctx.clone()),
            drift: DiagramDriftService::new(ctx.clone(), DiagramService::new(ctx.clone(), GitRepositoryInspector), GitRepositoryInspector),
            mockup_reviews: MockupReviewService::new(ctx.clone()),
            ctx,
        }
    }

    /// A diagram's drift reads git and the folder, so it joins the record once the transaction is over.
    pub async fn load(&self, entity: Option<AnchorEntity>, value: &str) -> Result<ContextRecord> {
        let mut record = in_read!(&self.ctx, |tx| self.load_in(&tx, entity, value).await)?;
        if let Some(diagram) = record.diagram.as_mut() {
            diagram.drift = Some(self.drift.check(diagram.id).await?);
        }
        Ok(record)
    }

    pub async fn load_in(&self, tx: &Tx, entity: Option<AnchorEntity>, value: &str) -> Result<ContextRecord> {
        let Some(entity) = entity else {
            return self.load_anywhere(tx, value).await;
        };
        match entity {
            AnchorEntity::Company => {
                match repo::company::find_by_name(tx.db(), value).await? {
                    Some(company) => self.render_company(tx, &company).await,
                    None => Err(RekallError::unknown_anchor(format!("No company matches '{value}'"))),
                }
            }
            AnchorEntity::Project => {
                let found = repo::project::find_by_label(tx.db(), value).await?;
                self.render_single_project(tx, found, value).await
            }
            AnchorEntity::Task => {
                let task = load::resolve_task(tx.db(), None, value).await?;
                self.render_task(tx, &task).await
            }
            AnchorEntity::Note => self.render_single_note(tx, value).await,
            AnchorEntity::Diagram => self.render_single_diagram(tx, value).await,
        }
    }

    pub async fn load_task(&self, project_label: &str, task_label: &str) -> Result<ContextRecord> {
        in_read!(&self.ctx, |tx| self.load_task_in(&tx, project_label, task_label).await)
    }

    pub async fn load_task_in(&self, tx: &Tx, project_label: &str, task_label: &str) -> Result<ContextRecord> {
        let task = load::resolve_task(tx.db(), Some(project_label), task_label).await?;
        self.render_task(tx, &task).await
    }

    /// The task's decisions as a context carries them, with no blank lines around: what a person reads in the console as the session reads it.
    pub async fn decisions_block(&self, task_id: Id) -> Result<String> {
        Ok(ContextRenderer.render_decisions(&self.decisions.list(task_id).await?).trim().to_string())
    }

    /// The developer every context opens with, empty until a person saves a profile.
    pub async fn developer(&self) -> Result<DeveloperProfileView> {
        self.developer.read().await
    }

    pub async fn developer_in(&self, tx: &Tx) -> Result<DeveloperProfileView> {
        self.developer.read_in(tx).await
    }

    /// The project and the task, as `/rk project:<label> task:<label>` loads them for this task.
    pub async fn for_task(&self, task_id: Id) -> Result<Vec<ContextRecord>> {
        in_read!(&self.ctx, |tx| self.for_task_in(&tx, task_id).await)
    }

    pub async fn for_task_in(&self, tx: &Tx, task_id: Id) -> Result<Vec<ContextRecord>> {
        let task = load::task_or_unknown(tx.db(), task_id).await?;
        let project = load::project_of(tx.db(), &task).await?;
        Ok(vec![self.render_project(tx, &project).await?, self.render_task(tx, &task).await?])
    }

    async fn load_anywhere(&self, tx: &Tx, value: &str) -> Result<ContextRecord> {
        let mut matches = Vec::new();
        if let Some(company) = repo::company::find_by_name(tx.db(), value).await? {
            matches.push(self.render_company(tx, &company).await?);
        }
        for project in repo::project::find_by_label(tx.db(), value).await? {
            matches.push(self.render_project(tx, &project).await?);
        }
        if let Some(task) = repo::task::find_by_code(tx.db(), value).await? {
            matches.push(self.render_task(tx, &task).await?);
        }
        if matches.is_empty() {
            return Err(RekallError::unknown_anchor(format!(
                "Nothing matches '{value}'. Known entities: {}",
                AnchorEntity::known_names()
            )));
        }
        if matches.len() > 1 {
            return Err(RekallError::ambiguous(value, matches.iter().map(|m| m.anchor.clone()).collect()));
        }
        Ok(matches.remove(0))
    }

    async fn render_single_project(&self, tx: &Tx, found: Vec<project::Model>, value: &str) -> Result<ContextRecord> {
        if found.is_empty() {
            return Err(RekallError::unknown_anchor(format!("No project matches '{value}'")));
        }
        if found.len() > 1 {
            let mut candidates = Vec::new();
            for project in &found {
                let company = company_of(tx, project).await?;
                candidates.push(format!("company:{}", company.name));
            }
            return Err(RekallError::ambiguous(value, candidates));
        }
        self.render_project(tx, &found[0]).await
    }

    /// A note loaded by its own anchor: the id's first eight characters or more. Fewer is
    /// refused, since a shorter prefix stops being unique long before it stops looking like one.
    async fn render_single_note(&self, tx: &Tx, value: &str) -> Result<ContextRecord> {
        let Some(prefix) = id_prefix(value) else {
            return Err(RekallError::unknown_anchor(format!(
                "'{value}' is not a note anchor. A note is loaded by the anchor its task's context gives, \
                 `note:` and the first {ANCHOR_ID_LENGTH} characters of its id."
            )));
        };
        let found = repo::document::find_by_anchor_prefix(tx.db(), &prefix).await?;
        if found.is_empty() {
            return Err(RekallError::unknown_anchor(format!("No note matches '{value}'")));
        }
        if found.len() > 1 {
            return Err(RekallError::ambiguous(value, found.iter().map(|d| d.anchor()).collect()));
        }
        let note = &found[0];
        let task = repo::task::require(tx.db(), note.task_id).await?;
        Ok(ContextRecord {
            kind: "Note".into(),
            label: note.title.clone(),
            anchor: note.anchor(),
            fields: vec![("kind".into(), note.kind.clone())],
            related: vec![format!("task:{}", task.code)],
            documents: vec![DocumentView::of(note).in_full()],
            ..Default::default()
        })
    }

    /// A diagram loaded by its id or the first eight characters of it, for a session that
    /// reconciles it: what it answers, where it is stored, the commit it was written at and its
    /// document. The drift is added by `load`.
    async fn render_single_diagram(&self, tx: &Tx, value: &str) -> Result<ContextRecord> {
        let Some(prefix) = id_prefix(value) else {
            return Err(RekallError::unknown_anchor(format!(
                "'{value}' is not a diagram anchor. A diagram is loaded as `diagram:` and its id, or the first {ANCHOR_ID_LENGTH} \
                 characters of it or more."
            )));
        };
        let mut found = repo::diagram::find_by_id_prefix(tx.db(), &prefix).await?;
        if found.is_empty() {
            return Err(RekallError::unknown_anchor(format!("No diagram matches '{value}'")));
        }
        if found.len() > 1 {
            return Err(RekallError::ambiguous(value, found.iter().map(|row| format!("diagram:{}", row.id)).collect()));
        }
        let row = found.remove(0);
        let project = repo::project::require(tx.db(), row.project_id).await?;
        let mut related = vec![project.anchor()];
        if let Some(task_id) = row.task_id {
            related.push(repo::task::require(tx.db(), task_id).await?.anchor());
        }
        Ok(ContextRecord {
            kind: "Diagram".into(),
            label: row.title.clone(),
            anchor: format!("diagram:{}", row.id),
            fields: diagram_fields(&row),
            related,
            diagram: Some(diagram_view(&row)?),
            ..Default::default()
        })
    }

    async fn render_company(&self, tx: &Tx, company: &company::Model) -> Result<ContextRecord> {
        let projects = repo::project::list_of_company(tx.db(), company.id).await?;
        Ok(ContextRecord {
            kind: "Company".into(),
            label: company.name.clone(),
            anchor: format!("company:{}", company.name),
            related: projects.iter().map(project::Model::anchor).collect(),
            description: company.description.clone(),
            ..Default::default()
        })
    }

    async fn render_project(&self, tx: &Tx, project: &project::Model) -> Result<ContextRecord> {
        let mut fields = vec![("status".to_string(), project.status.name().to_string())];
        if project.auto_commit {
            fields.push((
                "auto-commit".into(),
                "on. Claiming a step with `rekall_step`, or writing the wrapup of a task with no steps, commits \
                 everything in the project's folder and logs that commit against the step or task. Do not `git commit` \
                 yourself."
                    .into(),
            ));
        }
        if project.auto_approve_steps {
            fields.push((
                "auto-approve".into(),
                "on. A step claimed with `rekall_step`, or a task with no steps claimed by its wrapup, is approved at once: \
                 nobody reviews it in the console. The task's status is not changed."
                    .into(),
            ));
        }
        if project.knowledge_proposals {
            fields.push((
                "knowledge".into(),
                "propose. Before the wrapup that ends this session (before the claim that closes it; on a flow, before the final \
                 wrapup), propose what the session adds to the project's knowledge base: **At the end of a session** in the `/rk` \
                 file `enriching.md`. Proposals capture durable principles, behaviour and high-level design — never source file \
                 names, enum types or low-level code details."
                    .into(),
            ));
        }
        if project.live_preview {
            fields.push((
                "live-preview".into(),
                "on. Any work that changes what a person sees starts with a mockup, designed with the project's design skill where it names \
                 one. Plans place a mockup step before the first step that changes a screen, and screen steps build from the approved files in \
                 the `<mockup>` block. Call `rekall_preview` with the task anchor and action `prepare`, read the project's CSS and assets, \
                 write a standalone `index.html` with HTML and CSS only and example data in the draft, and copy any needed assets from the \
                 project or the shared folder into the draft. Scripts, `on*` handlers and `javascript:` URLs are refused on publish; show \
                 states with radio buttons, `<details>` or `:target`. Use relative asset paths and skip starting the project's runtime. Call \
                 `publish`, tell the user to click **Open mockup** on the task, write no application code, claim nothing, and wait. Apply \
                 each review comment to the draft and publish again to update the same browser tab. Claim only after the approval message \
                 arrives or when `<mockup state=\"approved\">` appears in context; never approve for the user and never call the approval \
                 address. Keep reusable assets in the shared folder for later drafts."
                    .into(),
            ));
        }
        let company = company_of(tx, project).await?;
        let tasks = repo::task::list_of_project(tx.db(), project.id).await?;
        let components = repo::project_component::list_of_project(tx.db(), project.id).await?;
        let connections = repo::project_connection::list_of_project(tx.db(), project.id).await?;
        let sections = repo::project_section::list_of_project(tx.db(), project.id).await?;
        Ok(ContextRecord {
            kind: "Project".into(),
            label: project.title.clone(),
            anchor: project.anchor(),
            fields,
            references: vec![self.referenced_company(tx, &company).await?],
            related: tasks.iter().map(|t| format!("task:{}", t.code)).collect(),
            components: components.iter().map(ProjectComponentView::of).collect(),
            connections: connections.iter().map(|(binding, connection)| ConnectionView::of(binding, connection)).collect(),
            blueprint: project.blueprint_markdown.clone(),
            sections: sections.into_iter().map(|section| section.title).collect(),
            description: project.description.clone(),
            ..Default::default()
        })
    }

    /// The task in full, then each task its description or steps name as `[[task:label]]`.
    async fn render_task(&self, tx: &Tx, task: &task::Model) -> Result<ContextRecord> {
        let project = load::project_of(tx.db(), task).await?;
        let siblings = repo::task::list_of_project(tx.db(), project.id).await?;
        let mut record = self.task_record(tx, task, &project, &siblings).await?;
        record.references.insert(0, self.referenced_project(tx, &project).await?);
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
        let steps: Vec<TaskStepView> =
            load::steps_of(db, task.id).await?.iter().map(|step| TaskStepView::of(step, &flow)).collect::<Result<_>>()?;

        let mut fields = vec![("status".to_string(), task.status.name().to_string())];
        let children: Vec<&task::Model> = siblings.iter().filter(|sibling| sibling.epic_id == Some(task.id)).collect();
        if task.is_epic() {
            fields.push(("kind".into(), epic_summary(&children)));
        }
        let drafts = steps.iter().filter(|s| s.state.draft()).count();
        let checklist = steps.len() - drafts;
        if checklist > 0 {
            let done = steps.iter().filter(|s| s.state.complete()).count();
            let running = steps.iter().filter(|s| s.state.running()).count();
            let claimed = steps.iter().filter(|s| s.state == TaskStepState::Claimed).count();
            let mut summary = format!("{done} of {checklist} done, {} open", checklist - done);
            if running > 0 {
                summary.push_str(&format!(", {running} running"));
            }
            if claimed > 0 {
                summary.push_str(&format!(", {claimed} awaiting review"));
            }
            fields.push(("steps".into(), summary));
        }
        if drafts > 0 {
            fields.push(("drafts".into(), format!("{drafts} not yet promoted to the checklist")));
        }
        if let Some(summary) = flow_summary(&steps) {
            fields.push(("flow".into(), summary));
        }
        if let Some(summary) = dependency_summary(&TaskWaitService::of_task_in(tx, task.id).await?) {
            fields.push(("depends-on".into(), summary));
        }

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
            fields,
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

    /// A project reached from one of its tasks: in full, but with no list of the tasks around it.
    async fn referenced_project(&self, tx: &Tx, project: &project::Model) -> Result<ContextRecord> {
        let full = Box::pin(self.render_project(tx, project)).await?;
        Ok(ContextRecord { related: Vec::new(), steps: Vec::new(), commits: Vec::new(), wrapup: None, ..full })
    }

    /// A company reached from one of its projects: in full, with no list of its other projects.
    async fn referenced_company(&self, tx: &Tx, company: &company::Model) -> Result<ContextRecord> {
        let full = self.render_company(tx, company).await?;
        Ok(ContextRecord { references: Vec::new(), related: Vec::new(), steps: Vec::new(), commits: Vec::new(), wrapup: None, ..full })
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

/// The tasks this one waits for and where each stands; the run queue starts the task only once all are accepted.
fn dependency_summary(waits: &[TaskWait]) -> Option<String> {
    if waits.is_empty() {
        return None;
    }
    let listed: Vec<String> = waits.iter().map(|wait| format!("`{}` ({})", wait.anchor, wait.state_text())).collect();
    Some(format!("{}. The run queue starts this task only once all are accepted.", listed.join(", ")))
}

/// What an epic is, for its field list: no steps of its own, and how far the tasks under it are.
fn epic_summary(children: &[&task::Model]) -> String {
    let done = children.iter().filter(|child| child.status == TaskStatus::Done).count();
    format!(
        "epic. It holds no steps: {} belong{} to it ({done} done), each inheriting its description and notes.",
        if children.len() == 1 { "1 task".to_string() } else { format!("{} tasks", children.len()) },
        if children.len() == 1 { "s" } else { "" }
    )
}

async fn company_of(tx: &Tx, project: &project::Model) -> Result<company::Model> {
    repo::company::find_by_id(tx.db(), project.company_id)
        .await?
        .ok_or_else(|| RekallError::internal(InternalFailure::Integrity, format!("Project {} has no company", project.id)))
}

/// Where a flow stands, for the field list: the step to work and the moves so far. `None` on a
/// plain checklist.
fn flow_summary(steps: &[TaskStepView]) -> Option<String> {
    let routed: Vec<&TaskStepView> = steps.iter().filter(|step| !step.state.draft()).collect();
    if routed.iter().all(|step| step.links.is_empty()) {
        return None;
    }
    let moves: usize = routed.iter().map(|step| step.visits.len()).sum();
    let summary = match (routed.iter().find(|step| step.is_current()), flow_entry(routed.iter().copied())) {
        (Some(current), _) => format!(
            "the steps are routed; the work stands on step {} \"{}\" after {moves} move{}. Claim it with the `outcome` that happened",
            current.position + 1,
            current.title,
            if moves == 1 { "" } else { "s" }
        ),
        (None, Some(entry)) if moves == 0 => {
            format!("the steps are routed and not started: the flow begins at step {} \"{}\"", entry.position + 1, entry.title)
        }
        _ => format!("the steps are routed; no step is current after {moves} moves"),
    };
    Some(summary)
}

#[cfg(test)]
#[path = "../../../tests/unit/context/service/context_service_tests.rs"]
mod tests;

/// An id prefix as an anchor carries it: lowercase hex of at least eight characters. Fewer is
/// refused, since a shorter prefix stops being unique long before it stops looking like one.
fn id_prefix(value: &str) -> Option<String> {
    static HEX: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[0-9a-f-]+$").expect("a valid pattern"));
    let prefix = jstr::strip(value).to_lowercase();
    (jstr::len(&prefix) >= ANCHOR_ID_LENGTH && HEX.is_match(&prefix)).then_some(prefix)
}

fn diagram_fields(row: &diagram::Model) -> Vec<(String, String)> {
    let commit = row.commit_hash.as_ref().map_or_else(
        || "none (written before commit tracking, or over changes that were not committed)".to_string(),
        |hash| format!("`{hash}`"),
    );
    vec![
        ("id".into(), format!("`{}`", row.id)),
        ("question".into(), row.question.clone()),
        ("walkthrough".into(), if row.walkthrough { "yes" } else { "no" }.into()),
        ("commit".into(), commit),
    ]
}

fn diagram_view(row: &diagram::Model) -> Result<ContextDiagramView> {
    let document = DocumentCodec::parse(&row.document_json)
        .map_err(|error| RekallError::internal(InternalFailure::CorruptData, format!("Diagram {}: {error}", row.id)))?;
    Ok(ContextDiagramView {
        id: row.id,
        walkthrough: row.walkthrough,
        explanation_missing: row.walkthrough && document.explanation.is_none(),
        document_json: row.document_json.clone(),
        drift: None,
    })
}
