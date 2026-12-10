use rekall_kernel::{jstr, Id, InternalFailure, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{
    knowledge_change, project, project_section, KnowledgeAction, KnowledgeChangeState, KnowledgeSnapshot, KnowledgeSubject, PageSnapshot,
};
use sha2::{Digest, Sha256};

use super::knowledge_proposal_service::{waiting_on, KnowledgeProposalService};
use crate::knowledge::model::write_target::WriteTarget;
use crate::knowledge::rule::{page_change_rules, proposal_rules};
use crate::knowledge::{PageDiscussionTarget, PageDiscussionView, PageEdit, ProposedChange, ProposedEdit};
use crate::section::rule::rules as section_rules;
use crate::{in_read, in_write, load, Ctx, ProjectRef, Tx};

#[derive(Clone)]
pub struct KnowledgePageDiscussionService {
    ctx: Ctx,
    proposals: KnowledgeProposalService,
}

struct ResolvedDiscussion {
    page: PageSnapshot,
    revision: String,
    waiting: Option<knowledge_change::Model>,
}

impl KnowledgePageDiscussionService {
    pub fn new(ctx: Ctx) -> Self {
        Self {
            proposals: KnowledgeProposalService::new(ctx.clone()),
            ctx,
        }
    }

    pub async fn read(&self, project: &ProjectRef, target: PageDiscussionTarget) -> Result<PageDiscussionView> {
        in_read!(&self.ctx, |tx| {
            let project = load::resolve_project(tx.db(), project).await?;
            self.read_in(&tx, project.id, target).await
        })
    }

    pub async fn read_on_project(&self, project_id: Id, target: PageDiscussionTarget) -> Result<PageDiscussionView> {
        in_read!(&self.ctx, |tx| self.read_in(&tx, project_id, target).await)
    }

    pub async fn read_in(&self, tx: &Tx, project_id: Id, target: PageDiscussionTarget) -> Result<PageDiscussionView> {
        let ResolvedDiscussion { page, revision, .. } = resolve(tx, project_id, target).await?;
        Ok(PageDiscussionView {
            title: page.title,
            area: page.area,
            markdown: page.body,
            revision,
        })
    }

    pub async fn propose(
        &self,
        project: &ProjectRef,
        target: PageDiscussionTarget,
        revision: &str,
        markdown: &str,
        reason: &str,
    ) -> Result<Id> {
        in_write!(&self.ctx, |tx| {
            let project = load::resolve_project(tx.db(), project).await?;
            self.propose_in(&mut tx, project, target, revision, markdown, reason).await
        })
    }

    async fn propose_in(
        &self,
        tx: &mut Tx,
        project: project::Model,
        target: PageDiscussionTarget,
        revision: &str,
        markdown: &str,
        reason: &str,
    ) -> Result<Id> {
        let resolved = resolve(tx, project.id, target).await?;
        if resolved.revision != revision {
            return Err(stale());
        }
        let body = section_rules::written_body(Some(markdown))?;
        if body == jstr::strip(&resolved.page.body) {
            return Err(RekallError::illegal("The discussion needs a change to the page markdown."));
        }
        if let Some(waiting) = resolved.waiting {
            let reason = proposal_rules::reason(Some(reason))?;
            let after = PageSnapshot { body, ..resolved.page };
            return self.proposals.revise_page_in(tx, waiting, after, reason).await;
        }
        self.propose_saved_page_in(tx, project, resolved.page.title, body, reason).await
    }

    async fn propose_saved_page_in(&self, tx: &mut Tx, project: project::Model, title: String, body: String, reason: &str) -> Result<Id> {
        let target = WriteTarget { project, task: None };
        let change = ProposedChange {
            edit: ProposedEdit::Page(PageEdit {
                action: KnowledgeAction::Rewrite,
                title: Some(title),
                body: Some(body),
                new_title: None,
                area: None,
            }),
            reason: Some(reason.to_string()),
            sources: Vec::new(),
        };
        Ok(self.proposals.record_in(tx, &target, &change, false).await?.change.id)
    }
}

async fn resolve(tx: &Tx, project_id: Id, target: PageDiscussionTarget) -> Result<ResolvedDiscussion> {
    match target {
        PageDiscussionTarget::Page { id } => saved_page(tx, project_id, id).await,
        PageDiscussionTarget::Change { id } => waiting_page(tx, project_id, id).await,
    }
}

async fn saved_page(tx: &Tx, project_id: Id, id: Id) -> Result<ResolvedDiscussion> {
    let saved = repo::project_section::require(tx.db(), id).await?;
    if saved.project_id != project_id {
        return Err(RekallError::not_found("Section", id));
    }
    if let Some(waiting) = waiting_on(tx.db(), project_id, KnowledgeSubject::Page, jstr::strip(&saved.title)).await? {
        return Err(RekallError::conflict(format!(
            "A proposal already waits for this page. Open change {} in Knowledge Changes.",
            waiting.id
        )));
    }
    let page = page_change_rules::snapshot(tx.db(), &saved).await?;
    let revision = revision(project_id, PageDiscussionTarget::Page { id }, &page, Some(&saved), None)?;
    Ok(ResolvedDiscussion {
        page,
        revision,
        waiting: None,
    })
}

async fn waiting_page(tx: &Tx, project_id: Id, id: Id) -> Result<ResolvedDiscussion> {
    let waiting = repo::knowledge_change::require(tx.db(), id).await?;
    if waiting.project_id != project_id {
        return Err(RekallError::not_found("Change", id));
    }
    if waiting.state != KnowledgeChangeState::Pending {
        return Err(stale());
    }
    if waiting.subject != KnowledgeSubject::Page || waiting.run_id.is_some() {
        return Err(unsupported());
    }
    let (before, after) = page_snapshots(&waiting)?;
    let live = proposal_baseline(tx, project_id, before, after).await?;
    let revision = revision(
        project_id,
        PageDiscussionTarget::Change { id },
        after,
        live.as_ref(),
        Some(&waiting),
    )?;
    Ok(ResolvedDiscussion {
        page: after.clone(),
        revision,
        waiting: Some(waiting),
    })
}

fn page_snapshots(change: &knowledge_change::Model) -> Result<(Option<&PageSnapshot>, &PageSnapshot)> {
    match (change.action, &change.before_snapshot, &change.after_snapshot) {
        (KnowledgeAction::Add, None, Some(KnowledgeSnapshot::Page(after))) => Ok((None, after)),
        (KnowledgeAction::Rewrite, Some(KnowledgeSnapshot::Page(before)), Some(KnowledgeSnapshot::Page(after))) => {
            Ok((Some(before), after))
        }
        _ => Err(unsupported()),
    }
}

async fn proposal_baseline(
    tx: &Tx,
    project_id: Id,
    before: Option<&PageSnapshot>,
    after: &PageSnapshot,
) -> Result<Option<project_section::Model>> {
    let title = before.map_or(after.title.as_str(), |page| &page.title);
    let current = page_change_rules::current(tx.db(), project_id, title).await?;
    if current.as_ref().map(|(_, snapshot)| snapshot) != before {
        return Err(stale());
    }
    let live = current.map(|(saved, _)| saved);
    if !jstr::equals_ignore_case(title, &after.title)
        && section_rules::clashing(tx.db(), project_id, &after.title, live.as_ref().map(|page| page.id))
            .await?
            .is_some()
    {
        return Err(stale());
    }
    Ok(live)
}

fn revision(
    project_id: Id,
    target: PageDiscussionTarget,
    page: &PageSnapshot,
    live: Option<&project_section::Model>,
    waiting: Option<&knowledge_change::Model>,
) -> Result<String> {
    let live = live.map(|row| (row.id, row.context_id, row.updated_at));
    let waiting = waiting.map(|row| {
        (
            &row.target_key,
            row.action,
            row.updated_at,
            &row.before_snapshot,
            &row.reason,
            &row.source_task_codes,
        )
    });
    let encoded = serde_json::to_vec(&(project_id, target, page, live, waiting))
        .map_err(|error| RekallError::internal(InternalFailure::Encoding, error))?;
    Ok(format!("{:x}", Sha256::digest(encoded)))
}

fn stale() -> RekallError {
    RekallError::conflict(
        "The discussion source has changed or the proposal is no longer waiting. Reload the source and agree on the revision again.",
    )
}

fn unsupported() -> RekallError {
    RekallError::illegal("Discuss a saved page or a standalone waiting page add or rewrite.")
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/service/knowledge_page_discussion_tests.rs"]
mod tests;
