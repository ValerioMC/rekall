use rekall_core::knowledge::rule::{page_change_rules, version_rules};
use rekall_core::Tx;
use rekall_kernel::{jstr, Result};
use rekall_store::{knowledge_change, project, project_section, KnowledgeAction, KnowledgeSnapshot, PageSnapshot};

use super::change_applier::{corrupt, gone, ChangeApplier};
use crate::section::ProjectSectionCommand;

impl ChangeApplier {
    pub(super) async fn apply_page_in(&self, tx: &mut Tx, project: &project::Model, change: &knowledge_change::Model) -> Result<()> {
        match (change.action, &change.before_snapshot, &change.after_snapshot) {
            (KnowledgeAction::Add, None, Some(KnowledgeSnapshot::Page(after))) => self.add_page_in(tx, project, after).await,
            (KnowledgeAction::Rewrite, Some(KnowledgeSnapshot::Page(before)), Some(KnowledgeSnapshot::Page(after))) => {
                let page = self.kept_page_in(tx, project, change, &before.title).await?;
                self.rewrite_page_in(tx, project, &page, before, after).await
            }
            (KnowledgeAction::Remove, Some(KnowledgeSnapshot::Page(before)), None) => {
                let page = self.kept_page_in(tx, project, change, &before.title).await?;
                self.writers.pages.delete_in(tx, page.id).await?;
                self.writers.contexts.delete_if_empty_in(tx, page.context_id).await
            }
            _ => Err(corrupt(change)),
        }
    }

    async fn add_page_in(&self, tx: &mut Tx, project: &project::Model, after: &PageSnapshot) -> Result<()> {
        let context = self.writers.contexts.named_in(tx, project.id, &after.area).await?;
        let command = ProjectSectionCommand {
            title: Some(after.title.clone()),
            body_markdown: Some(after.body.clone()),
            context_id: Some(context.id.to_string()),
        };
        self.writers.pages.create_in(tx, project.id, command).await?;
        Ok(())
    }

    /// The page titled `title`, once the state about to be replaced is kept.
    async fn kept_page_in(
        &self,
        tx: &mut Tx,
        project: &project::Model,
        change: &knowledge_change::Model,
        title: &str,
    ) -> Result<project_section::Model> {
        let (page, _) = page_change_rules::current(tx.db(), project.id, title).await?.ok_or_else(|| gone("page"))?;
        let state = version_rules::page(tx.db(), page.id).await?;
        self.keep_in(tx, change, page.id, state).await?;
        Ok(page)
    }

    /// An area the change leaves empty goes with it.
    async fn rewrite_page_in(
        &self,
        tx: &mut Tx,
        project: &project::Model,
        page: &project_section::Model,
        before: &PageSnapshot,
        after: &PageSnapshot,
    ) -> Result<()> {
        let command = ProjectSectionCommand { title: Some(after.title.clone()), body_markdown: Some(after.body.clone()), context_id: None };
        self.writers.pages.update_in(tx, page.id, command).await?;
        if jstr::equals_ignore_case(&before.area, &after.area) {
            return Ok(());
        }
        let context = self.writers.contexts.named_in(tx, project.id, &after.area).await?;
        self.writers.pages.move_to_in(tx, page.id, context.id).await?;
        self.writers.contexts.delete_if_empty_in(tx, page.context_id).await
    }
}
