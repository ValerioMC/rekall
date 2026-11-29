//! How a proposed component change is read against the project's components.

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{project, project_component, ComponentSnapshot, KnowledgeAction, KnowledgeSnapshot, KnowledgeSubject};
use sea_orm::ConnectionTrait;

use crate::component::rule::rules;
use crate::component::{ComponentDraft, ComponentText};
use crate::knowledge::{ComponentEdit, DraftedChange};
use crate::text_rule;

/// The component named `name` (ignoring case) as it is now.
pub async fn current(db: &impl ConnectionTrait, project_id: Id, name: &str) -> Result<Option<(project_component::Model, ComponentSnapshot)>> {
    let found = repo::project_component::list_of_project(db, project_id).await?.into_iter().find(|component| rules::is_same_name(&component.name, name));
    Ok(found.map(with_snapshot))
}

/// The component an add would double: the one named like it, else the one holding its folder.
pub async fn holding(db: &impl ConnectionTrait, project_id: Id, name: &str, folder: &str) -> Result<Option<(project_component::Model, ComponentSnapshot)>> {
    let components = repo::project_component::list_of_project(db, project_id).await?;
    let found = rules::matching(&components, name, folder, |component| (&component.name, &component.folder)).cloned();
    Ok(found.map(with_snapshot))
}

pub(in crate::knowledge) async fn drafted(db: &impl ConnectionTrait, project: &project::Model, edit: &ComponentEdit) -> Result<DraftedChange> {
    if edit.action == KnowledgeAction::Add {
        return added(db, project, edit).await;
    }
    let name = rules::name(edit.name.as_deref())?;
    let (_, before) = current(db, project.id, &name).await?.ok_or_else(|| {
        RekallError::illegal(format!("No component is named '{name}'. A rewrite or removal needs one that exists."))
    })?;
    let after = match edit.action {
        KnowledgeAction::Remove => None,
        _ => Some(rewritten(project, &before, edit)?),
    };
    Ok(change(edit.action, before.name.clone(), Some(before), after))
}

async fn added(db: &impl ConnectionTrait, project: &project::Model, edit: &ComponentEdit) -> Result<DraftedChange> {
    let draft = ComponentDraft {
        name: edit.name.as_deref(),
        folder: edit.folder.as_deref(),
        summary: edit.summary.as_deref(),
        description: edit.description.as_deref(),
    };
    let ComponentText { name, folder, summary, description } = rules::written(project, &draft)?;
    if let Some((existing, _)) = holding(db, project.id, &name, &folder).await? {
        return Err(RekallError::illegal(format!(
            "This project already has the component '{}' under that name or folder. Rewrite it instead.",
            existing.name
        )));
    }
    let after = ComponentSnapshot { name: name.clone(), folder, summary, description };
    Ok(change(KnowledgeAction::Add, name, None, Some(after)))
}

fn change(action: KnowledgeAction, target_key: String, before: Option<ComponentSnapshot>, after: Option<ComponentSnapshot>) -> DraftedChange {
    DraftedChange {
        subject: KnowledgeSubject::Component,
        action,
        target_key,
        before: before.map(KnowledgeSnapshot::Component),
        after: after.map(KnowledgeSnapshot::Component),
    }
}

fn with_snapshot(component: project_component::Model) -> (project_component::Model, ComponentSnapshot) {
    let snapshot = ComponentSnapshot {
        name: component.name.clone(),
        folder: component.folder.clone(),
        summary: component.summary.clone(),
        description: component.description.clone(),
    };
    (component, snapshot)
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
