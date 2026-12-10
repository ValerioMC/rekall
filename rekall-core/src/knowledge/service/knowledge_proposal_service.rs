use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{knowledge_change, project, task, KnowledgeChangeState, KnowledgeSnapshot, KnowledgeSubject, PageSnapshot, SourceTasks};
use sea_orm::{ActiveModelTrait, ConnectionTrait, IntoActiveModel};

use crate::knowledge::model::write_target::WriteTarget;
use crate::knowledge::rule::proposal_rules;
use crate::knowledge::{
    DraftedChange, KnowledgeChangeView, KnowledgeProposal, KnowledgeProposed, KnowledgeStreamEvent, ProposedChange, RecordedChange,
};
use crate::{in_write, load, Ctx, ProjectRef, Tx};

/// Checks a writer's changes against the knowledge base and keeps them for a person. One change
/// waits per record; a call is recorded whole or not at all.
#[derive(Clone)]
pub struct KnowledgeProposalService {
    ctx: Ctx,
}

impl KnowledgeProposalService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn propose(
        &self,
        project_ref: Option<&ProjectRef>,
        task_code: Option<&str>,
        proposal: KnowledgeProposal,
    ) -> Result<KnowledgeProposed> {
        if proposal.changes.is_empty() && proposal.covered.is_empty() {
            return Err(RekallError::illegal("Nothing to record: send `changes`, or the codes of the tasks you read in `covered`."));
        }
        in_write!(&self.ctx, |tx| {
            let target = target(tx.db(), project_ref, task_code).await?;
            let covered = tasks_of(tx.db(), &target.project, &proposal.covered).await?;
            let run_id = proposal.restructure.then(Id::random);
            let mut recorded = Vec::with_capacity(proposal.changes.len());
            for (index, change) in proposal.changes.iter().enumerate() {
                let one = self.record(&tx, &target, change, proposal.replace, run_id).await;
                recorded.push(one.map_err(|failure| in_change(index + 1, failure))?);
            }
            for task in &covered {
                repo::knowledge_coverage::cover(tx.db(), task.id, self.ctx.now()).await?;
            }
            tx.publish(KnowledgeStreamEvent { project_id: target.project.id });
            let waiting = repo::knowledge_change::list_pending_of_project(tx.db(), target.project.id).await?;
            Ok::<_, RekallError>(KnowledgeProposed {
                project_anchor: target.project.anchor(),
                recorded,
                waiting: waiting.iter().map(KnowledgeChangeView::of).collect(),
                covered: covered.into_iter().map(|task| task.code).collect(),
            })
        })
    }

    /// One change standing for a session's direct write, in the transaction that decided it waits.
    pub(super) async fn record_in(&self, tx: &mut Tx, target: &WriteTarget, change: &ProposedChange, replace: bool) -> Result<RecordedChange> {
        let recorded = self.record(tx, target, change, replace, None).await?;
        tx.publish(KnowledgeStreamEvent { project_id: target.project.id });
        Ok(recorded)
    }

    pub(super) async fn revise_page_in(&self, tx: &mut Tx, waiting: knowledge_change::Model, after: PageSnapshot, reason: String) -> Result<Id> {
        let revised = knowledge_change::Model {
            after_snapshot: Some(KnowledgeSnapshot::Page(after)),
            reason,
            ..waiting.clone()
        };
        repo::update_if_changed(tx.db(), &waiting, revised, self.ctx.now()).await?;
        tx.publish(KnowledgeStreamEvent { project_id: waiting.project_id });
        Ok(waiting.id)
    }

    async fn record(&self, tx: &Tx, target: &WriteTarget, change: &ProposedChange, replace: bool, run_id: Option<Id>) -> Result<RecordedChange> {
        let reason = proposal_rules::reason(change.reason.as_deref())?;
        let mut sources = tasks_of(tx.db(), &target.project, &change.sources).await?;
        sources.extend(target.task.clone());
        let codes = sources.into_iter().map(|task| task.code);
        let drafted = proposal_rules::drafted(tx.db(), &target.project, &change.edit).await?;
        match waiting_on(tx.db(), target.project.id, drafted.subject, &drafted.target_key).await? {
            Some(waiting) if !replace => Err(already_waiting(&waiting)),
            Some(waiting) => {
                let replaced = self.replace(tx, waiting, drafted, reason, codes, run_id).await?;
                Ok(RecordedChange { change: KnowledgeChangeView::of(&replaced), replaced: true })
            }
            None => {
                let added = self.insert(tx, target.project.id, drafted, reason, SourceTasks::default().joined(codes), run_id).await?;
                Ok(RecordedChange { change: KnowledgeChangeView::of(&added), replaced: false })
            }
        }
    }

    async fn insert(
        &self,
        tx: &Tx,
        project_id: Id,
        drafted: DraftedChange,
        reason: String,
        sources: SourceTasks,
        run_id: Option<Id>,
    ) -> Result<knowledge_change::Model> {
        let now = self.ctx.now();
        let change = knowledge_change::Model {
            id: Id::random(),
            project_id,
            subject: drafted.subject,
            action: drafted.action,
            target_key: drafted.target_key,
            before_snapshot: drafted.before,
            after_snapshot: drafted.after,
            reason,
            source_task_codes: sources,
            state: KnowledgeChangeState::Pending,
            created_at: now,
            updated_at: now,
            decided_at: None,
            run_id,
            kept_at: None,
            reverted_at: None,
        };
        change.validate()?;
        change.clone().into_active_model().insert(tx.db()).await?;
        Ok(change)
    }

    /// The waiting change takes the new edit and keeps the record it started from, so a page edited
    /// by hand in between still shows as out of date.
    async fn replace(
        &self,
        tx: &Tx,
        waiting: knowledge_change::Model,
        drafted: DraftedChange,
        reason: String,
        sources: impl Iterator<Item = String>,
        run_id: Option<Id>,
    ) -> Result<knowledge_change::Model> {
        let mut replaced = waiting.clone();
        replaced.run_id = run_id.or(waiting.run_id);
        replaced.action = drafted.action;
        replaced.after_snapshot = drafted.after;
        replaced.reason = reason;
        replaced.source_task_codes = replaced.source_task_codes.joined(sources);
        repo::update_if_changed(tx.db(), &waiting, replaced, self.ctx.now()).await
    }
}

/// The project of the task when one is named, else the project named.
pub(super) async fn target(db: &impl ConnectionTrait, project_ref: Option<&ProjectRef>, task_code: Option<&str>) -> Result<WriteTarget> {
    match (task_code, project_ref) {
        (Some(task_code), _) => {
            let task = load::resolve_task(db, project_ref.map(|reference| reference.label.as_str()), task_code).await?;
            let project = load::project_of(db, &task).await?;
            Ok(WriteTarget { project, task: Some(task) })
        }
        (None, Some(reference)) => Ok(WriteTarget { project: load::resolve_project(db, reference).await?, task: None }),
        (None, None) => Err(RekallError::illegal("Name a project, or a task and its project.")),
    }
}

/// The tasks of the project behind `codes`; one the project lacks is refused.
async fn tasks_of(db: &impl ConnectionTrait, project: &project::Model, codes: &[String]) -> Result<Vec<task::Model>> {
    let mut tasks = Vec::with_capacity(codes.len());
    for code in codes {
        let code = jstr::strip(code);
        match repo::task::find_by_code(db, code).await? {
            Some(task) if task.project_id == project.id => tasks.push(task),
            _ => return Err(RekallError::illegal(format!("`{}` has no task '{code}'.", project.anchor()))),
        }
    }
    Ok(tasks)
}

pub(super) async fn waiting_on(
    db: &impl ConnectionTrait, project_id: Id, subject: KnowledgeSubject, target_key: &str,
) -> Result<Option<knowledge_change::Model>> {
    let waiting = repo::knowledge_change::list_pending_of_project(db, project_id).await?;
    Ok(waiting
        .into_iter()
        .find(|change| change.subject == subject && jstr::equals_ignore_case(&change.target_key, target_key)))
}

fn already_waiting(waiting: &knowledge_change::Model) -> RekallError {
    let view = KnowledgeChangeView::of(waiting);
    let from = if view.source_task_codes.is_empty() { String::new() } else { format!(", from {}", view.source_task_codes.join(", ")) };
    RekallError::illegal(format!(
        "A change is already waiting on the {} '{}': {}{from}. Its reason: {} Read it, then pass `replace` to put yours in its place.",
        view.subject_word(),
        view.title,
        view.action.name().to_lowercase(),
        view.reason
    ))
}

/// A refusal that names the change of the call it came from.
fn in_change(number: usize, failure: RekallError) -> RekallError {
    match failure {
        RekallError::IllegalArgument(message) => RekallError::illegal(format!("Change {number}: {message} Nothing was recorded.")),
        other => other,
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/service/knowledge_proposal_service_tests.rs"]
mod tests;
