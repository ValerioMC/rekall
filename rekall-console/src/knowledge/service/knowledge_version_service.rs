//! The earlier states kept of a page, a component or a blueprint: listed, and put back. A restore
//! keeps the state it replaces as a new version, and brings a removed record back under its id.

use rekall_core::knowledge::rule::version_rules;
use rekall_core::knowledge::{KnowledgeStreamEvent, Replacement};
use rekall_core::{in_read, in_write, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{knowledge_version, ComponentSnapshot, EntryVersion, PageVersion, VersionSnapshot};

use crate::component::ProjectComponentCommand;
use crate::knowledge::{KnowledgeVersionView, KnowledgeWriters};
use crate::section::{CoordinateCommand, ProjectSectionCommand};

const RESTORED: &str = "Replaced by a restore";

#[derive(Clone)]
pub struct KnowledgeVersionService {
    ctx: Ctx,
    writers: KnowledgeWriters,
}

impl KnowledgeVersionService {
    pub fn new(ctx: Ctx, writers: KnowledgeWriters) -> Self {
        Self { ctx, writers }
    }

    /// The versions of one record, the latest first.
    pub async fn list(&self, record_id: Id) -> Result<Vec<KnowledgeVersionView>> {
        in_read!(&self.ctx, |tx| {
            let versions = repo::knowledge_version::list_of_record_newest_first(tx.db(), record_id).await?;
            Ok::<_, RekallError>(versions.into_iter().map(KnowledgeVersionView::of).collect())
        })
    }

    pub async fn restore(&self, version_id: Id) -> Result<KnowledgeVersionView> {
        in_write!(&self.ctx, |tx| {
            let version = self.restore_in(&mut tx, version_id, RESTORED).await?;
            tx.publish(KnowledgeStreamEvent { project_id: version.project_id });
            Ok::<_, RekallError>(KnowledgeVersionView::of(version))
        })
    }

    /// Puts the record back as the version kept it; what it replaces is kept as a version saying `why`.
    pub(in crate::knowledge) async fn restore_in(&self, tx: &mut Tx, version_id: Id, why: &'static str) -> Result<knowledge_version::Model> {
        let version = repo::knowledge_version::require(tx.db(), version_id).await?;
        match &version.snapshot {
            VersionSnapshot::Page(page) => self.restore_page_in(tx, &version, page, why).await?,
            VersionSnapshot::Component(component) => self.restore_component_in(tx, &version, component, why).await?,
            VersionSnapshot::Blueprint(blueprint) => {
                let project = repo::project::require(tx.db(), version.project_id).await?;
                self.keep_in(tx, &version, version_rules::blueprint(&project), why).await?;
                self.writers.projects.set_blueprint_in(tx, project.id, &blueprint.markdown).await?;
            }
        }
        Ok(version)
    }

    /// A page that is still there keeps its place; a removed one goes back to the area it was in.
    async fn restore_page_in(&self, tx: &mut Tx, version: &knowledge_version::Model, page: &PageVersion, why: &'static str) -> Result<()> {
        if repo::project_section::find_by_id(tx.db(), version.record_id).await?.is_some() {
            let state = version_rules::page(tx.db(), version.record_id).await?;
            self.keep_in(tx, version, state, why).await?;
            let command = ProjectSectionCommand { title: Some(page.title.clone()), body_markdown: Some(page.body.clone()), context_id: None };
            self.writers.pages.update_in(tx, version.record_id, command).await?;
            self.writers.coordinates.clear_page_in(tx, version.record_id).await?;
        } else {
            let context = self.writers.contexts.named_in(tx, version.project_id, &page.area).await?;
            self.writers.pages.restore_in(tx, version.record_id, context.id, &page.title, page.body.clone()).await?;
        }
        for entry in &page.entries {
            self.restore_entry_in(tx, version, entry).await?;
        }
        Ok(())
    }

    /// The entry comes back without a connection or source task that is gone by now.
    async fn restore_entry_in(&self, tx: &mut Tx, version: &knowledge_version::Model, entry: &EntryVersion) -> Result<()> {
        let connection = match entry.project_connection_id {
            Some(id) => repo::project_connection::find(tx.db(), version.project_id, id).await?,
            None => None,
        };
        let source = match entry.source_task_id {
            Some(id) => repo::task::find_by_id(tx.db(), id).await?,
            None => None,
        };
        let command = CoordinateCommand {
            section_id: Some(version.record_id.to_string()),
            name: Some(entry.name.clone()),
            address: Some(entry.address.clone()),
            environment: Some(entry.environment.clone()),
            note: Some(entry.note.clone()),
            project_connection_id: connection.map(|binding| binding.id.to_string()),
            source_task_id: source.map(|task| task.id),
        };
        self.writers.coordinates.create_in(tx, version.project_id, command).await?;
        Ok(())
    }

    async fn restore_component_in(&self, tx: &mut Tx, version: &knowledge_version::Model, component: &ComponentSnapshot, why: &'static str) -> Result<()> {
        let command = ProjectComponentCommand {
            name: Some(component.name.clone()),
            folder: Some(component.folder.clone()),
            summary: Some(component.summary.clone()),
            description: Some(component.description.clone()),
        };
        match repo::project_component::find_by_id(tx.db(), version.record_id).await? {
            Some(current) => {
                self.keep_in(tx, version, version_rules::component(&current), why).await?;
                self.writers.components.update_in(tx, current.id, command).await?;
                Ok(())
            }
            None => self.writers.components.restore_in(tx, version.record_id, version.project_id, command).await,
        }
    }

    async fn keep_in(&self, tx: &Tx, restored: &knowledge_version::Model, state: VersionSnapshot, why: &'static str) -> Result<()> {
        let replacement = Replacement {
            project_id: restored.project_id,
            record_id: restored.record_id,
            why,
            sources: Vec::new(),
            change_id: None,
        };
        version_rules::keep(tx.db(), replacement, state, self.ctx.now()).await
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/knowledge/service/knowledge_version_service_tests.rs"]
mod tests;
