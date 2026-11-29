//! The earlier states kept of a record of the knowledge base, written by whatever replaces it.

use rekall_kernel::{Id, Instant, Result};
use rekall_store::repository as repo;
use rekall_store::{
    knowledge_version, project, project_component, ComponentSnapshot, EntryVersion, KnowledgeSubject, PageVersion, SourceTasks,
    VersionSnapshot,
};
use sea_orm::ConnectionTrait;

use super::blueprint_change_rules;
use crate::knowledge::Replacement;

/// A page as it is now, with its entries.
pub async fn page(db: &impl ConnectionTrait, page_id: Id) -> Result<VersionSnapshot> {
    let page = repo::project_section::require(db, page_id).await?;
    let area = repo::section_context::require(db, page.context_id).await?.title;
    let entries = repo::section_coordinate::list_of_section(db, page.id)
        .await?
        .into_iter()
        .map(|entry| EntryVersion {
            name: entry.name,
            address: entry.address,
            environment: entry.environment,
            note: entry.note,
            project_connection_id: entry.project_connection_id,
            source_task_id: entry.source_task_id,
        })
        .collect();
    Ok(VersionSnapshot::Page(PageVersion { title: page.title, area, body: page.body_markdown, entries }))
}

pub fn component(component: &project_component::Model) -> VersionSnapshot {
    VersionSnapshot::Component(ComponentSnapshot {
        name: component.name.clone(),
        folder: component.folder.clone(),
        summary: component.summary.clone(),
        description: component.description.clone(),
    })
}

pub fn blueprint(project: &project::Model) -> VersionSnapshot {
    VersionSnapshot::Blueprint(blueprint_change_rules::current(project))
}

/// Keeps `state` as the record's latest version, before it is replaced.
pub async fn keep(db: &impl ConnectionTrait, replacement: Replacement, state: VersionSnapshot, now: Instant) -> Result<()> {
    let subject = match state {
        VersionSnapshot::Page(_) => KnowledgeSubject::Page,
        VersionSnapshot::Component(_) => KnowledgeSubject::Component,
        VersionSnapshot::Blueprint(_) => KnowledgeSubject::Blueprint,
    };
    let version = knowledge_version::Model {
        id: Id::random(),
        project_id: replacement.project_id,
        subject,
        record_id: replacement.record_id,
        number: 0,
        snapshot: state,
        reason: replacement.why.to_string(),
        source_task_codes: SourceTasks::default().joined(replacement.sources),
        change_id: replacement.change_id,
        created_at: now,
    };
    repo::knowledge_version::append(db, version).await?;
    Ok(())
}
