use rekall_core::knowledge::rule::{coordinate_change_rules, page_change_rules, version_rules};
use rekall_core::Tx;
use rekall_kernel::{Id, Result};
use rekall_store::{knowledge_change, project, section_coordinate, CoordinateSnapshot, KnowledgeAction, KnowledgeSnapshot};

use super::change_applier::{corrupt, gone, ChangeApplier};
use crate::section::CoordinateCommand;

impl ChangeApplier {
    /// An entry change counts as a change of its page, whose state is kept first.
    pub(super) async fn apply_coordinate_in(&self, tx: &mut Tx, project: &project::Model, change: &knowledge_change::Model) -> Result<()> {
        match (change.action, &change.before_snapshot, &change.after_snapshot) {
            (KnowledgeAction::Add, None, Some(KnowledgeSnapshot::Coordinate(after))) => self.add_entry_in(tx, project, change, after).await,
            (KnowledgeAction::Rewrite, Some(KnowledgeSnapshot::Coordinate(before)), Some(KnowledgeSnapshot::Coordinate(after))) => {
                let entry = entry_now(tx, project, before).await?;
                self.rewrite_entry_in(tx, project, change, &entry, after).await
            }
            (KnowledgeAction::Remove, Some(KnowledgeSnapshot::Coordinate(before)), None) => {
                let entry = entry_now(tx, project, before).await?;
                self.keep_page_of_entry_in(tx, change, entry.section_id).await?;
                self.writers.coordinates.delete_in(tx, entry.id).await
            }
            _ => Err(corrupt(change)),
        }
    }

    async fn add_entry_in(
        &self,
        tx: &mut Tx,
        project: &project::Model,
        change: &knowledge_change::Model,
        after: &CoordinateSnapshot,
    ) -> Result<()> {
        let page_id = page_of(tx, project, after).await?;
        self.keep_page_of_entry_in(tx, change, page_id).await?;
        let command = CoordinateCommand {
            section_id: Some(page_id.to_string()),
            name: Some(after.name.clone()),
            address: Some(after.address.clone()),
            environment: Some(after.environment.clone()),
            note: Some(after.note.clone()),
            project_connection_id: Some(binding_of(tx, project, after).await?),
            source_task_id: coordinate_change_rules::added_by(tx.db(), &change.source_task_codes.0).await?,
        };
        self.writers.coordinates.create_in(tx, project.id, command).await?;
        Ok(())
    }

    async fn rewrite_entry_in(
        &self,
        tx: &mut Tx,
        project: &project::Model,
        change: &knowledge_change::Model,
        entry: &section_coordinate::Model,
        after: &CoordinateSnapshot,
    ) -> Result<()> {
        let page_id = page_of(tx, project, after).await?;
        self.keep_page_of_entry_in(tx, change, entry.section_id).await?;
        if page_id != entry.section_id {
            self.keep_page_of_entry_in(tx, change, page_id).await?;
        }
        let command = CoordinateCommand {
            section_id: Some(page_id.to_string()),
            address: Some(after.address.clone()),
            note: Some(after.note.clone()),
            project_connection_id: Some(binding_of(tx, project, after).await?),
            ..CoordinateCommand::default()
        };
        self.writers.coordinates.update_in(tx, entry.id, command).await?;
        Ok(())
    }

    async fn keep_page_of_entry_in(&self, tx: &Tx, change: &knowledge_change::Model, page_id: Id) -> Result<()> {
        let state = version_rules::page(tx.db(), page_id).await?;
        self.keep_in(tx, change, page_id, state).await
    }
}

async fn entry_now(tx: &Tx, project: &project::Model, entry: &CoordinateSnapshot) -> Result<section_coordinate::Model> {
    let found = coordinate_change_rules::current(tx.db(), project.id, &entry.name, &entry.environment).await?;
    found.map(|(entry, _)| entry).ok_or_else(|| gone("entry"))
}

/// The page by the id it had when proposed, or by title for one that was only a proposal then.
async fn page_of(tx: &Tx, project: &project::Model, entry: &CoordinateSnapshot) -> Result<Id> {
    if let Some(page_id) = entry.page_id {
        return Ok(page_id);
    }
    let found = page_change_rules::current(tx.db(), project.id, &entry.page).await?;
    found.map(|(page, _)| page.id).ok_or_else(|| gone("page"))
}

/// The id of the connection the entry names, as the command takes it: blank for none.
async fn binding_of(tx: &Tx, project: &project::Model, entry: &CoordinateSnapshot) -> Result<String> {
    let binding = coordinate_change_rules::binding_labelled(tx.db(), project.id, entry.connection.as_deref()).await?;
    Ok(binding.map(|binding| binding.id.to_string()).unwrap_or_default())
}
