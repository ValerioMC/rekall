use rekall_core::knowledge::rule::coverage_rules;
use rekall_core::knowledge::KnowledgeCoverageView;
use rekall_core::{in_read, Ctx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;

/// How far a project's executed tasks have been read into its knowledge base.
#[derive(Clone)]
pub struct KnowledgeCoverageService {
    ctx: Ctx,
}

impl KnowledgeCoverageService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn of_project(&self, project_id: Id) -> Result<KnowledgeCoverageView> {
        in_read!(&self.ctx, |tx| {
            let project = repo::project::require(tx.db(), project_id).await?;
            Ok::<_, RekallError>(coverage_rules::of_project(tx.db(), project.id).await?.counts)
        })
    }
}
