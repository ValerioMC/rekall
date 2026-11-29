//! Whether a waiting change can still be applied to the knowledge base as it is.

use rekall_core::knowledge::rule::{blueprint_change_rules, component_change_rules, coordinate_change_rules, page_change_rules};
use rekall_kernel::{jstr, InternalFailure, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{
    knowledge_change, project, project_component, ComponentSnapshot, CoordinateSnapshot, KnowledgeAction, KnowledgeChangeState,
    KnowledgeSnapshot, KnowledgeSubject,
};
use sea_orm::ConnectionTrait;

use crate::knowledge::ChangeBlocker;

/// Where a waiting change stands: out of date, held back by its page, or neither.
#[derive(Debug, Default, PartialEq, Eq)]
pub(in crate::knowledge) struct Standing {
    pub stale: bool,
    pub blocker: Option<ChangeBlocker>,
}

impl Standing {
    fn out_of_date() -> Self {
        Self { stale: true, blocker: None }
    }

    fn held_by(blocker: ChangeBlocker) -> Self {
        Self { stale: false, blocker: Some(blocker) }
    }
}

/// `history` is every change of the project, which says whether a missing page is still on its way.
pub(in crate::knowledge) async fn standing(
    db: &impl ConnectionTrait,
    project: &project::Model,
    change: &knowledge_change::Model,
    history: &[knowledge_change::Model],
) -> Result<Standing> {
    let now = current(db, project, change).await?;
    if outdated(change.before_snapshot.as_ref(), now.as_ref()) {
        return Ok(Standing::out_of_date());
    }
    match &change.after_snapshot {
        Some(KnowledgeSnapshot::Coordinate(entry)) => page_standing(db, project, entry, history).await,
        _ => Ok(Standing::default()),
    }
}

/// The record a change is about as it is now, if the project has it.
async fn current(db: &impl ConnectionTrait, project: &project::Model, change: &knowledge_change::Model) -> Result<Option<KnowledgeSnapshot>> {
    let named = change.before_snapshot.as_ref().or(change.after_snapshot.as_ref());
    let named = named.ok_or_else(|| RekallError::internal(InternalFailure::CorruptData, "A change holds its record before or after"))?;
    Ok(match named {
        KnowledgeSnapshot::Page(page) => {
            page_change_rules::current(db, project.id, &page.title).await?.map(|(_, now)| KnowledgeSnapshot::Page(now))
        }
        KnowledgeSnapshot::Coordinate(entry) => coordinate_change_rules::current(db, project.id, &entry.name, &entry.environment)
            .await?
            .map(|(_, now)| KnowledgeSnapshot::Coordinate(now)),
        KnowledgeSnapshot::Blueprint(_) => Some(KnowledgeSnapshot::Blueprint(blueprint_change_rules::current(project))),
        KnowledgeSnapshot::Component(component) => current_component(db, project, change.action, component)
            .await?
            .map(|(_, now)| KnowledgeSnapshot::Component(now)),
    })
}

/// An add is also out of date once another component holds its folder.
async fn current_component(
    db: &impl ConnectionTrait,
    project: &project::Model,
    action: KnowledgeAction,
    component: &ComponentSnapshot,
) -> Result<Option<(project_component::Model, ComponentSnapshot)>> {
    if action == KnowledgeAction::Add {
        return component_change_rules::holding(db, project.id, &component.name, &component.folder).await;
    }
    component_change_rules::current(db, project.id, &component.name).await
}

/// An add is out of date once its record exists; anything else once its record is gone or differs.
fn outdated(before: Option<&KnowledgeSnapshot>, now: Option<&KnowledgeSnapshot>) -> bool {
    match (before, now) {
        (None, now) => now.is_some(),
        (Some(_), None) => true,
        (Some(KnowledgeSnapshot::Coordinate(before)), Some(KnowledgeSnapshot::Coordinate(now))) => {
            without_page_title(before) != without_page_title(now)
        }
        (Some(before), Some(now)) => before != now,
    }
}

/// Renaming the page an entry sits on does not edit the entry.
fn without_page_title(entry: &CoordinateSnapshot) -> CoordinateSnapshot {
    CoordinateSnapshot { page: String::new(), ..entry.clone() }
}

async fn page_standing(
    db: &impl ConnectionTrait,
    project: &project::Model,
    entry: &CoordinateSnapshot,
    history: &[knowledge_change::Model],
) -> Result<Standing> {
    if let Some(page_id) = entry.page_id {
        let there = repo::project_section::find_by_id(db, page_id).await?.is_some();
        return Ok(if there { Standing::default() } else { Standing::out_of_date() });
    }
    if page_change_rules::current(db, project.id, &entry.page).await?.is_some() {
        return Ok(Standing::default());
    }
    Ok(missing_page(&entry.page, history))
}

/// A page the project lacks is held back by the change that would add it, waiting or rejected.
fn missing_page(page: &str, history: &[knowledge_change::Model]) -> Standing {
    let adding = |state: KnowledgeChangeState| {
        history.iter().find(|change| {
            change.state == state
                && change.subject == KnowledgeSubject::Page
                && change.action == KnowledgeAction::Add
                && jstr::equals_ignore_case(&change.target_key, page)
        })
    };
    if let Some(waiting) = adding(KnowledgeChangeState::Pending) {
        return Standing::held_by(ChangeBlocker::PageWaiting { change_id: waiting.id, page: waiting.target_key.clone() });
    }
    if adding(KnowledgeChangeState::Rejected).is_some() {
        return Standing::held_by(ChangeBlocker::PageRejected { page: page.to_string() });
    }
    Standing::out_of_date()
}
