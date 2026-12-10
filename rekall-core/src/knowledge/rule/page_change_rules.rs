//! How a proposed page change is read against the project's pages.

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{project_section, KnowledgeAction, KnowledgeSnapshot, KnowledgeSubject, PageSnapshot};
use sea_orm::ConnectionTrait;

use crate::knowledge::{DraftedChange, PageEdit};
use crate::section::rule::context_rules::{self, GENERAL_TITLE};
use crate::section::rule::rules;
use crate::text_rule;

/// The page titled `title` (ignoring case) as it is now.
pub async fn current(db: &impl ConnectionTrait, project_id: Id, title: &str) -> Result<Option<(project_section::Model, PageSnapshot)>> {
    let Some(page) = rules::clashing(db, project_id, title, None).await? else {
        return Ok(None);
    };
    let snapshot = snapshot(db, &page).await?;
    Ok(Some((page, snapshot)))
}

pub(in crate::knowledge) async fn snapshot(db: &impl ConnectionTrait, page: &project_section::Model) -> Result<PageSnapshot> {
    let area = repo::section_context::require(db, page.context_id).await?.title;
    Ok(PageSnapshot { title: page.title.clone(), area, body: page.body_markdown.clone() })
}

pub(in crate::knowledge) async fn drafted(db: &impl ConnectionTrait, project_id: Id, edit: &PageEdit) -> Result<DraftedChange> {
    let title = rules::title(edit.title.as_deref())?;
    match edit.action {
        KnowledgeAction::Add => added(db, project_id, title, edit).await,
        KnowledgeAction::Rewrite => {
            let before = require(db, project_id, &title).await?;
            let after = rewritten(db, project_id, &before, edit).await?;
            Ok(change(edit.action, before.1.title.clone(), Some(before.1), Some(after)))
        }
        KnowledgeAction::Remove => {
            let (_, before) = require(db, project_id, &title).await?;
            Ok(change(edit.action, before.title.clone(), Some(before), None))
        }
    }
}

async fn added(db: &impl ConnectionTrait, project_id: Id, title: String, edit: &PageEdit) -> Result<DraftedChange> {
    if let Some((existing, _)) = current(db, project_id, &title).await? {
        return Err(RekallError::illegal(format!(
            "This project already has a page titled '{}'. Rewrite it, or add the new page under another title.",
            existing.title
        )));
    }
    let after = PageSnapshot {
        area: area(db, project_id, edit.area.as_deref(), None).await?,
        body: rules::written_body(edit.body.as_deref())?,
        title: title.clone(),
    };
    Ok(change(KnowledgeAction::Add, title, None, Some(after)))
}

async fn rewritten(
    db: &impl ConnectionTrait,
    project_id: Id,
    (page, before): &(project_section::Model, PageSnapshot),
    edit: &PageEdit,
) -> Result<PageSnapshot> {
    let title = match text_rule::present(edit.new_title.as_deref()) {
        Some(wanted) => rules::title(Some(wanted))?,
        None => before.title.clone(),
    };
    if let Some(clash) = rules::clashing(db, project_id, &title, Some(page.id)).await? {
        return Err(rules::clash_refusal(&clash));
    }
    let body = match text_rule::present(edit.body.as_deref()) {
        Some(body) => rules::written_body(Some(body))?,
        None => before.body.clone(),
    };
    let area = area(db, project_id, edit.area.as_deref(), Some(&before.area)).await?;
    Ok(PageSnapshot { title, area, body })
}

/// The area named, spelt as the project spells it when it has it; otherwise `kept`, and for a new
/// page the project's first.
async fn area(db: &impl ConnectionTrait, project_id: Id, named: Option<&str>, kept: Option<&str>) -> Result<String> {
    if let Some(named) = text_rule::present(named) {
        let wanted = context_rules::title(Some(named))?;
        let existing = context_rules::clashing(db, project_id, &wanted, None).await?;
        return Ok(existing.map_or(wanted, |context| context.title));
    }
    if let Some(kept) = kept {
        return Ok(kept.to_string());
    }
    let first = repo::section_context::list_of_project(db, project_id).await?.into_iter().next();
    Ok(first.map_or_else(|| GENERAL_TITLE.to_string(), |context| context.title))
}

async fn require(db: &impl ConnectionTrait, project_id: Id, title: &str) -> Result<(project_section::Model, PageSnapshot)> {
    current(db, project_id, title).await?.ok_or_else(|| {
        RekallError::illegal(format!(
            "No page is titled '{title}'. A rewrite or removal needs a page that exists; to change one still waiting to be \
             added, send `add` with `replace`."
        ))
    })
}

fn change(action: KnowledgeAction, target_key: String, before: Option<PageSnapshot>, after: Option<PageSnapshot>) -> DraftedChange {
    DraftedChange {
        subject: KnowledgeSubject::Page,
        action,
        target_key,
        before: before.map(KnowledgeSnapshot::Page),
        after: after.map(KnowledgeSnapshot::Page),
    }
}
