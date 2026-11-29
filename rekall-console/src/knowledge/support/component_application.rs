use rekall_core::knowledge::rule::{component_change_rules, version_rules};
use rekall_core::Tx;
use rekall_kernel::Result;
use rekall_store::{knowledge_change, project, project_component, ComponentSnapshot, KnowledgeAction, KnowledgeSnapshot};

use super::change_applier::{corrupt, gone, ChangeApplier};
use crate::component::ProjectComponentCommand;

impl ChangeApplier {
    pub(super) async fn apply_component_in(&self, tx: &mut Tx, project: &project::Model, change: &knowledge_change::Model) -> Result<()> {
        match (change.action, &change.before_snapshot, &change.after_snapshot) {
            (KnowledgeAction::Add, None, Some(KnowledgeSnapshot::Component(after))) => {
                let command = ProjectComponentCommand { name: Some(after.name.clone()), ..command_of(after) };
                self.writers.components.create_in(tx, project.id, command).await?;
                Ok(())
            }
            (KnowledgeAction::Rewrite, Some(KnowledgeSnapshot::Component(before)), Some(KnowledgeSnapshot::Component(after))) => {
                let component = self.kept_component_in(tx, project, change, &before.name).await?;
                self.writers.components.update_in(tx, component.id, command_of(after)).await?;
                Ok(())
            }
            (KnowledgeAction::Remove, Some(KnowledgeSnapshot::Component(before)), None) => {
                let component = self.kept_component_in(tx, project, change, &before.name).await?;
                self.writers.components.delete_in(tx, component.id).await
            }
            _ => Err(corrupt(change)),
        }
    }

    /// The component named `name`, once the state about to be replaced is kept.
    async fn kept_component_in(
        &self,
        tx: &Tx,
        project: &project::Model,
        change: &knowledge_change::Model,
        name: &str,
    ) -> Result<project_component::Model> {
        let (component, _) = component_change_rules::current(tx.db(), project.id, name).await?.ok_or_else(|| gone("component"))?;
        self.keep_in(tx, change, component.id, version_rules::component(&component)).await?;
        Ok(component)
    }
}

/// The fields of a snapshot but its name, which an edit keeps.
fn command_of(component: &ComponentSnapshot) -> ProjectComponentCommand {
    ProjectComponentCommand {
        name: None,
        folder: Some(component.folder.clone()),
        summary: Some(component.summary.clone()),
        description: Some(component.description.clone()),
    }
}
