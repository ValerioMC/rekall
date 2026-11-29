use rekall_core::knowledge::rule::version_rules;
use rekall_core::Tx;
use rekall_kernel::Result;
use rekall_store::{knowledge_change, project, KnowledgeSnapshot};

use super::change_applier::{corrupt, ChangeApplier};

impl ChangeApplier {
    pub(super) async fn apply_blueprint_in(&self, tx: &mut Tx, project: &project::Model, change: &knowledge_change::Model) -> Result<()> {
        let Some(KnowledgeSnapshot::Blueprint(after)) = &change.after_snapshot else {
            return Err(corrupt(change));
        };
        self.keep_in(tx, change, project.id, version_rules::blueprint(project)).await?;
        self.writers.projects.set_blueprint_in(tx, project.id, &after.markdown).await
    }
}
