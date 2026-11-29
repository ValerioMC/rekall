use rekall_core::knowledge::rule::{component_change_rules, version_rules};
use rekall_core::Tx;
use rekall_kernel::Result;
use rekall_store::{knowledge_change, project, ComponentSnapshot, KnowledgeAction, KnowledgeSnapshot};

use super::change_applier::{corrupt, gone, ChangeApplier};
use crate::component::ProjectComponentCommand;

impl ChangeApplier {
    pub(super) async fn apply_component_in(&self, tx: &mut Tx, project: &project::Model, change: &knowledge_change::Model) -> Result<()> {
        let Some(KnowledgeSnapshot::Component(before)) = &change.before_snapshot else {
            return Err(corrupt(change));
        };
        let (component, _) = component_change_rules::current(tx.db(), project.id, &before.name).await?.ok_or_else(|| gone("component"))?;
        self.keep_in(tx, change, component.id, version_rules::component(&component)).await?;
        match (change.action, &change.after_snapshot) {
            (KnowledgeAction::Rewrite, Some(KnowledgeSnapshot::Component(after))) => {
                self.writers.components.update_in(tx, component.id, command_of(after)).await?;
                Ok(())
            }
            (KnowledgeAction::Remove, None) => self.writers.components.delete_in(tx, component.id).await,
            _ => Err(corrupt(change)),
        }
    }
}

fn command_of(component: &ComponentSnapshot) -> ProjectComponentCommand {
    ProjectComponentCommand {
        name: None,
        folder: Some(component.folder.clone()),
        summary: Some(component.summary.clone()),
        description: Some(component.description.clone()),
    }
}
