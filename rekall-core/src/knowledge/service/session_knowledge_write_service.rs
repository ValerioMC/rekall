use rekall_kernel::{jstr, Id, Result};
use rekall_store::repository as repo;
use rekall_store::{knowledge_change, project, ComponentSnapshot, KnowledgeAction, KnowledgeSnapshot, VersionSnapshot};
use sea_orm::ConnectionTrait;

use super::knowledge_proposal_service::{self, KnowledgeProposalService};
use crate::component::rule::rules as component_rules;
use crate::component::{ComponentDraft, ComponentText, ComponentWritten, ProjectComponentService};
use crate::knowledge::model::write_target::WriteTarget;
use crate::knowledge::rule::version_rules;
use crate::knowledge::{
    ComponentEdit, KnowledgeStreamEvent, PageEdit, ProposedChange, ProposedEdit, Replacement, SessionWrite, WaitingWrite,
};
use crate::note::OnTitleClash;
use crate::section::rule::rules as section_rules;
use crate::section::{ProjectSectionService, SectionDraft, SectionWritten};
use crate::{in_write, load, Ctx, ProjectRef, Tx};

const PAGE_REASON: &str = "Written by a session with rekall_project_section.";
const PAGE_REPLACED: &str = "Replaced by a session with rekall_project_section";
const COMPONENT_REASON: &str = "Written by a session with rekall_component.";
const COMPONENT_REPLACED: &str = "Replaced by a session with rekall_component";

/// The gate of a session's direct writes. A project that reviews them gets a waiting change and its
/// records stay as they are; otherwise the write lands and what it replaced is kept as a version.
#[derive(Clone)]
pub struct SessionKnowledgeWriteService {
    ctx: Ctx,
    sections: ProjectSectionService,
    components: ProjectComponentService,
    proposals: KnowledgeProposalService,
}

impl SessionKnowledgeWriteService {
    pub fn new(ctx: Ctx) -> Self {
        Self {
            sections: ProjectSectionService::new(ctx.clone()),
            components: ProjectComponentService::new(ctx.clone()),
            proposals: KnowledgeProposalService::new(ctx.clone()),
            ctx,
        }
    }

    /// A page of the task's project, or of the project named. A waiting change on it, like the page
    /// itself, is only replaced with `Replace`.
    pub async fn write_page(
        &self,
        project_ref: Option<&ProjectRef>,
        task_code: Option<&str>,
        draft: SectionDraft<'_>,
        on_clash: OnTitleClash,
    ) -> Result<SessionWrite<SectionWritten>> {
        in_write!(&self.ctx, |tx| {
            let target = knowledge_proposal_service::target(tx.db(), project_ref, task_code).await?;
            if target.project.review_session_writes {
                self.propose_page_in(&mut tx, &target, draft, on_clash).await
            } else {
                self.save_page_in(&mut tx, &target, draft, on_clash).await.map(SessionWrite::Written)
            }
        })
    }

    /// A component of the project named, from the task when it is one of that project's. `replace`
    /// concerns a waiting change alone.
    pub async fn write_component(
        &self,
        project_ref: &ProjectRef,
        task_code: Option<&str>,
        draft: ComponentDraft<'_>,
        replace: bool,
    ) -> Result<SessionWrite<ComponentWritten>> {
        in_write!(&self.ctx, |tx| {
            let project = load::resolve_project(tx.db(), project_ref).await?;
            let task = match task_code {
                Some(code) => repo::task::find_by_code(tx.db(), jstr::strip(code)).await?.filter(|task| task.project_id == project.id),
                None => None,
            };
            let target = WriteTarget { project, task };
            if target.project.review_session_writes {
                self.propose_component_in(&mut tx, &target, draft, replace).await
            } else {
                self.save_component_in(&mut tx, &target, draft).await.map(SessionWrite::Written)
            }
        })
    }

    async fn save_page_in(&self, tx: &mut Tx, target: &WriteTarget, draft: SectionDraft<'_>, on_clash: OnTitleClash) -> Result<SectionWritten> {
        let title = section_rules::title(draft.title)?;
        let held = match section_rules::clashing(tx.db(), target.project.id, &title, None).await? {
            Some(page) => Some((page.id, version_rules::page(tx.db(), page.id).await?)),
            None => None,
        };
        let written = self.sections.write_in(tx, &target.project, draft, on_clash).await?;
        if let Some((page_id, before)) = held {
            let after = version_rules::page(tx.db(), page_id).await?;
            if before != after {
                self.keep_in(tx, target, page_id, before, PAGE_REPLACED).await?;
            }
        }
        Ok(written)
    }

    async fn save_component_in(&self, tx: &mut Tx, target: &WriteTarget, draft: ComponentDraft<'_>) -> Result<ComponentWritten> {
        let wanted = component_rules::written(&target.project, &draft)?;
        let existing = repo::project_component::list_of_project(tx.db(), target.project.id).await?;
        let held = component_rules::matching(&existing, &wanted.name, &wanted.folder, |component| (&component.name, &component.folder))
            .map(|component| (component.id, version_rules::component(component)));
        let written = self.components.write_in(tx, &target.project, draft).await?;
        if let Some((component_id, before)) = held {
            let after = version_rules::component(&repo::project_component::require(tx.db(), component_id).await?);
            if before != after {
                self.keep_in(tx, target, component_id, before, COMPONENT_REPLACED).await?;
            }
        }
        Ok(written)
    }

    async fn keep_in(&self, tx: &mut Tx, target: &WriteTarget, record_id: Id, state: VersionSnapshot, why: &'static str) -> Result<()> {
        let replacement = Replacement {
            project_id: target.project.id,
            record_id,
            why,
            sources: target.task.iter().map(|task| task.code.clone()).collect(),
            change_id: None,
        };
        version_rules::keep(tx.db(), replacement, state, self.ctx.now()).await?;
        tx.publish(KnowledgeStreamEvent { project_id: target.project.id });
        Ok(())
    }

    async fn propose_page_in(
        &self,
        tx: &mut Tx,
        target: &WriteTarget,
        draft: SectionDraft<'_>,
        on_clash: OnTitleClash,
    ) -> Result<SessionWrite<SectionWritten>> {
        let title = section_rules::title(draft.title)?;
        let body = section_rules::written_body(draft.body)?;
        let edit = match section_rules::clashing(tx.db(), target.project.id, &title, None).await? {
            Some(page) if on_clash == OnTitleClash::Refuse => return Err(section_rules::clash_refusal(&page)),
            Some(page) => page_edit(KnowledgeAction::Rewrite, page.title, None, body),
            None => added_page(tx.db(), &target.project, title, body, draft.context).await?,
        };
        let replace = on_clash == OnTitleClash::Replace;
        self.wait_in(tx, target, ProposedEdit::Page(edit), PAGE_REASON, replace).await
    }

    async fn propose_component_in(
        &self,
        tx: &mut Tx,
        target: &WriteTarget,
        draft: ComponentDraft<'_>,
        replace: bool,
    ) -> Result<SessionWrite<ComponentWritten>> {
        let wanted = component_rules::written(&target.project, &draft)?;
        let edit = component_edit(tx.db(), &target.project, wanted).await?;
        self.wait_in(tx, target, ProposedEdit::Component(edit), COMPONENT_REASON, replace).await
    }

    async fn wait_in<T>(
        &self,
        tx: &mut Tx,
        target: &WriteTarget,
        edit: ProposedEdit,
        reason: &str,
        replace: bool,
    ) -> Result<SessionWrite<T>> {
        let change = ProposedChange { edit, reason: Some(reason.to_string()), sources: Vec::new() };
        let recorded = self.proposals.record_in(tx, target, &change, replace).await?;
        Ok(SessionWrite::Waiting(Box::new(WaitingWrite { project_anchor: target.project.anchor(), recorded })))
    }
}

/// An add of a page the project lacks. One already waiting under that title keeps its spelling and
/// area, as a page keeps them through a rewrite.
async fn added_page(
    db: &impl ConnectionTrait,
    project: &project::Model,
    title: String,
    body: String,
    context: Option<&str>,
) -> Result<PageEdit> {
    let waiting = waiting_adds(db, project.id).await?;
    let held = waiting.iter().find_map(|after| match after {
        KnowledgeSnapshot::Page(page) if jstr::equals_ignore_case(&page.title, &title) => Some(page),
        _ => None,
    });
    Ok(match held {
        Some(page) => page_edit(KnowledgeAction::Add, page.title.clone(), Some(page.area.clone()), body),
        None => page_edit(KnowledgeAction::Add, title, context.map(str::to_string), body),
    })
}

/// A rewrite of the component the write is about, or its add. Either way it goes by the name that
/// component, or the add already waiting for it, has.
async fn component_edit(db: &impl ConnectionTrait, project: &project::Model, wanted: ComponentText) -> Result<ComponentEdit> {
    let existing = repo::project_component::list_of_project(db, project.id).await?;
    let known = component_rules::matching(&existing, &wanted.name, &wanted.folder, |component| (&component.name, &component.folder));
    let (action, name) = match known {
        Some(component) => (KnowledgeAction::Rewrite, component.name.clone()),
        None => {
            let held = waiting_add_name(db, project.id, &wanted).await?;
            (KnowledgeAction::Add, held.unwrap_or(wanted.name))
        }
    };
    Ok(ComponentEdit {
        action,
        name: Some(name),
        folder: Some(wanted.folder),
        summary: Some(wanted.summary),
        description: Some(wanted.description),
    })
}

async fn waiting_add_name(db: &impl ConnectionTrait, project_id: Id, wanted: &ComponentText) -> Result<Option<String>> {
    let adds: Vec<ComponentSnapshot> = waiting_adds(db, project_id)
        .await?
        .into_iter()
        .filter_map(|after| match after {
            KnowledgeSnapshot::Component(component) => Some(component),
            _ => None,
        })
        .collect();
    let held = component_rules::matching(&adds, &wanted.name, &wanted.folder, |component| (&component.name, &component.folder));
    Ok(held.map(|component| component.name.clone()))
}

/// What every waiting add of the project would create.
async fn waiting_adds(db: &impl ConnectionTrait, project_id: Id) -> Result<Vec<KnowledgeSnapshot>> {
    let waiting: Vec<knowledge_change::Model> = repo::knowledge_change::list_pending_of_project(db, project_id).await?;
    Ok(waiting
        .into_iter()
        .filter(|change| change.action == KnowledgeAction::Add)
        .filter_map(|change| change.after_snapshot)
        .collect())
}

fn page_edit(action: KnowledgeAction, title: String, area: Option<String>, body: String) -> PageEdit {
    PageEdit { action, title: Some(title), new_title: None, area, body: Some(body) }
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/service/session_knowledge_write_service_tests.rs"]
mod tests;
