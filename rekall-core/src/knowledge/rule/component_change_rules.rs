//! How a proposed component change is read against the project's components.

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{project, project_component, ComponentSnapshot, KnowledgeAction, KnowledgeSnapshot, KnowledgeSubject};
use sea_orm::ConnectionTrait;

use crate::component::rule::rules;
use crate::knowledge::{ComponentEdit, DraftedChange};
use crate::text_rule;

/// The component named `name` (ignoring case) as it is now.
pub async fn current(db: &impl ConnectionTrait, project_id: Id, name: &str) -> Result<Option<(project_component::Model, ComponentSnapshot)>> {
    let found = repo::project_component::list_of_project(db, project_id).await?.into_iter().find(|component| rules::is_same_name(&component.name, name));
    Ok(found.map(|component| {
        let snapshot = ComponentSnapshot {
            name: component.name.clone(),
            folder: component.folder.clone(),
            summary: component.summary.clone(),
            description: component.description.clone(),
        };
        (component, snapshot)
    }))
}

pub(in crate::knowledge) async fn drafted(db: &impl ConnectionTrait, project: &project::Model, edit: &ComponentEdit) -> Result<DraftedChange> {
    if edit.action == KnowledgeAction::Add {
        return Err(RekallError::illegal("A component is only rewritten or removed here; record a new one with `rekall_component`."));
    }
    let name = rules::name(edit.name.as_deref())?;
    let (_, before) = current(db, project.id, &name).await?.ok_or_else(|| {
        RekallError::illegal(format!("No component is named '{name}'. A rewrite or removal needs one that exists."))
    })?;
    let after = match edit.action {
        KnowledgeAction::Remove => None,
        _ => Some(rewritten(project, &before, edit)?),
    };
    Ok(DraftedChange {
        subject: KnowledgeSubject::Component,
        action: edit.action,
        target_key: before.name.clone(),
        before: Some(KnowledgeSnapshot::Component(before)),
        after: after.map(KnowledgeSnapshot::Component),
    })
}

fn rewritten(project: &project::Model, before: &ComponentSnapshot, edit: &ComponentEdit) -> Result<ComponentSnapshot> {
    let mut after = before.clone();
    if let Some(folder) = text_rule::present(edit.folder.as_deref()) {
        after.folder = rules::absolute_folder(project, &rules::folder(Some(folder))?);
    }
    if let Some(summary) = text_rule::present(edit.summary.as_deref()) {
        after.summary = rules::written_summary(Some(summary))?;
    }
    if let Some(description) = text_rule::present(edit.description.as_deref()) {
        after.description = rules::written_description(Some(description))?;
    }
    Ok(after)
}
