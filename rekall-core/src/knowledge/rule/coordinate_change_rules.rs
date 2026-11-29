//! How a proposed Where to find it change is read against the project's entries and pages.

use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{project_connection, section_coordinate, CoordinateSnapshot, KnowledgeAction, KnowledgeSnapshot, KnowledgeSubject};
use sea_orm::ConnectionTrait;

use crate::knowledge::{CoordinateEdit, DraftedChange};
use crate::section::rule::{coordinate_rules, rules};
use crate::text_rule;

/// Keeps a name and an environment apart inside one target key.
const KEY_SEPARATOR: char = '\u{1f}';

/// The entry with this name in this environment (ignoring case) as it is now.
pub async fn current(
    db: &impl ConnectionTrait,
    project_id: Id,
    name: &str,
    environment: &str,
) -> Result<Option<(section_coordinate::Model, CoordinateSnapshot)>> {
    let Some(entry) = coordinate_rules::clashing(db, project_id, name, environment, None).await? else {
        return Ok(None);
    };
    let page = repo::project_section::require(db, entry.section_id).await?;
    let connection = match entry.project_connection_id {
        Some(id) => repo::project_connection::find(db, project_id, id).await?.map(|binding| binding.label),
        None => None,
    };
    let snapshot = CoordinateSnapshot {
        page: page.title,
        page_id: Some(page.id),
        name: entry.name.clone(),
        environment: entry.environment.clone(),
        address: entry.address.clone(),
        note: entry.note.clone(),
        connection,
    };
    Ok(Some((entry, snapshot)))
}

pub(in crate::knowledge) async fn drafted(db: &impl ConnectionTrait, project_id: Id, edit: &CoordinateEdit) -> Result<DraftedChange> {
    let name = coordinate_rules::name(edit.name.as_deref())?;
    let environment = coordinate_rules::environment(edit.environment.as_deref())?;
    let existing = current(db, project_id, &name, &environment).await?.map(|(_, snapshot)| snapshot);
    match (edit.action, existing) {
        (KnowledgeAction::Add, None) => {
            let after = added(db, project_id, name, environment, edit).await?;
            Ok(change(edit.action, key(&after), None, Some(after)))
        }
        (KnowledgeAction::Add, Some(existing)) => Err(RekallError::illegal(format!(
            "This project already has an entry named '{}' in that environment. Rewrite it instead.",
            existing.name
        ))),
        (KnowledgeAction::Rewrite, Some(before)) => {
            let after = rewritten(db, project_id, &before, edit).await?;
            Ok(change(edit.action, key(&before), Some(before), Some(after)))
        }
        (KnowledgeAction::Remove, Some(before)) => Ok(change(edit.action, key(&before), Some(before), None)),
        (_, None) => Err(RekallError::illegal(format!(
            "No entry is named '{name}' in that environment. A rewrite or removal needs one that exists, named with its \
             `environment`; to change one still waiting to be added, send `add` with `replace`."
        ))),
    }
}

async fn added(
    db: &impl ConnectionTrait,
    project_id: Id,
    name: String,
    environment: String,
    edit: &CoordinateEdit,
) -> Result<CoordinateSnapshot> {
    let wanted = text_rule::present(edit.page.as_deref())
        .ok_or_else(|| RekallError::illegal("A new entry needs the `page` it sits on, by title."))?;
    let (page, page_id) = page_named(db, project_id, wanted).await?;
    Ok(CoordinateSnapshot {
        page,
        page_id,
        name,
        environment,
        address: coordinate_rules::address(edit.address.as_deref())?,
        note: coordinate_rules::note(edit.note.as_deref())?,
        connection: connection_label(db, project_id, edit.connection.as_deref()).await?,
    })
}

async fn rewritten(db: &impl ConnectionTrait, project_id: Id, before: &CoordinateSnapshot, edit: &CoordinateEdit) -> Result<CoordinateSnapshot> {
    let mut after = before.clone();
    if let Some(wanted) = text_rule::present(edit.page.as_deref()) {
        (after.page, after.page_id) = page_named(db, project_id, wanted).await?;
    }
    if let Some(address) = text_rule::present(edit.address.as_deref()) {
        after.address = coordinate_rules::address(Some(address))?;
    }
    if edit.note.is_some() {
        after.note = coordinate_rules::note(edit.note.as_deref())?;
    }
    if edit.connection.is_some() {
        after.connection = connection_label(db, project_id, edit.connection.as_deref()).await?;
    }
    Ok(after)
}

/// The title and id of the page an entry goes on: one the project has, or one a waiting change
/// would add, which has no id yet.
async fn page_named(db: &impl ConnectionTrait, project_id: Id, wanted: &str) -> Result<(String, Option<Id>)> {
    if let Some(page) = rules::clashing(db, project_id, wanted, None).await? {
        return Ok((page.title, Some(page.id)));
    }
    let waiting = repo::knowledge_change::list_pending_of_project(db, project_id).await?.into_iter().find(|change| {
        change.subject == KnowledgeSubject::Page
            && change.action == KnowledgeAction::Add
            && jstr::equals_ignore_case(&change.target_key, wanted)
    });
    match waiting {
        Some(change) => Ok((change.target_key, None)),
        None => Err(RekallError::illegal(format!("No page is titled '{wanted}' and no waiting change adds one."))),
    }
}

/// The task an entry is said to come from: the first of a change's sources still there.
pub async fn added_by(db: &impl ConnectionTrait, sources: &[String]) -> Result<Option<Id>> {
    for code in sources {
        if let Some(task) = repo::task::find_by_code(db, code).await? {
            return Ok(Some(task.id));
        }
    }
    Ok(None)
}

/// The project's binding labelled `named` (ignoring case); none for a blank one, and a refusal for
/// a label it does not bind.
pub async fn binding_labelled(db: &impl ConnectionTrait, project_id: Id, named: Option<&str>) -> Result<Option<project_connection::Model>> {
    let Some(wanted) = text_rule::present(named) else {
        return Ok(None);
    };
    let bindings: Vec<project_connection::Model> =
        repo::project_connection::list_of_project(db, project_id).await?.into_iter().map(|(binding, _)| binding).collect();
    let labels: Vec<&str> = bindings.iter().map(|binding| binding.label.as_str()).collect();
    let bound = if labels.is_empty() { "It binds none.".to_string() } else { format!("It binds: {}.", labels.join(", ")) };
    match bindings.into_iter().find(|binding| jstr::equals_ignore_case(&binding.label, wanted)) {
        Some(binding) => Ok(Some(binding)),
        None => Err(RekallError::illegal(format!("This project binds no connection labelled '{wanted}'. {bound}"))),
    }
}

async fn connection_label(db: &impl ConnectionTrait, project_id: Id, named: Option<&str>) -> Result<Option<String>> {
    Ok(binding_labelled(db, project_id, named).await?.map(|binding| binding.label))
}

fn key(entry: &CoordinateSnapshot) -> String {
    format!("{}{KEY_SEPARATOR}{}", entry.name, entry.environment)
}

fn change(action: KnowledgeAction, target_key: String, before: Option<CoordinateSnapshot>, after: Option<CoordinateSnapshot>) -> DraftedChange {
    DraftedChange {
        subject: KnowledgeSubject::Coordinate,
        action,
        target_key,
        before: before.map(KnowledgeSnapshot::Coordinate),
        after: after.map(KnowledgeSnapshot::Coordinate),
    }
}
