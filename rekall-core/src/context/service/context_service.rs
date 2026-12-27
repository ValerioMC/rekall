//! Resolves anchors and walks the associations: up to the parent records in full with their
//! notes, down to the children as anchors only, and a task's wrapup and steps in full.

use rekall_kernel::{Id, RekallError, Result};
use rekall_store::repository as repo;

use crate::commit::GitRepositoryInspector;
use crate::context::{choose_principles, AnchorEntity, ContextRecord, ContextRenderer, SessionPurpose};
use crate::decision::DecisionService;
use crate::diagram::{DiagramDriftService, DiagramService};
use crate::preview::MockupReviewService;
use crate::principle::ProjectPrincipleService;
use crate::profile::{DeveloperProfileService, DeveloperProfileView};
use crate::wrapup::WrapupFreshnessService;
use crate::{in_read, load, Ctx, Tx};

mod project_record;
mod single_record;
mod task_record;

#[derive(Clone)]
pub struct ContextService {
    ctx: Ctx,
    freshness: WrapupFreshnessService,
    decisions: DecisionService,
    developer: DeveloperProfileService,
    principles: ProjectPrincipleService,
    drift: DiagramDriftService,
    mockup_reviews: MockupReviewService,
}

impl ContextService {
    pub fn new(ctx: Ctx) -> Self {
        Self {
            freshness: WrapupFreshnessService::new(ctx.clone()),
            decisions: DecisionService::new(ctx.clone()),
            developer: DeveloperProfileService::new(ctx.clone()),
            principles: ProjectPrincipleService::new(ctx.clone()),
            drift: DiagramDriftService::new(ctx.clone(), DiagramService::new(ctx.clone(), GitRepositoryInspector), GitRepositoryInspector),
            mockup_reviews: MockupReviewService::new(ctx.clone()),
            ctx,
        }
    }

    /// A diagram's drift reads git and the folder, so it joins the record once the transaction is over.
    pub async fn load(&self, entity: Option<AnchorEntity>, value: &str, purpose: SessionPurpose) -> Result<ContextRecord> {
        let mut record = in_read!(&self.ctx, |tx| self.load_in(&tx, entity, value, purpose).await)?;
        if let Some(diagram) = record.diagram.as_mut() {
            diagram.drift = Some(self.drift.check(diagram.id).await?);
        }
        Ok(record)
    }

    pub async fn load_in(&self, tx: &Tx, entity: Option<AnchorEntity>, value: &str, purpose: SessionPurpose) -> Result<ContextRecord> {
        let Some(entity) = entity else {
            return self.load_anywhere(tx, value, purpose).await;
        };
        match entity {
            AnchorEntity::Company => {
                match repo::company::find_by_name(tx.db(), value).await? {
                    Some(company) => self.render_company(tx, &company).await,
                    None => Err(RekallError::unknown_anchor(format!("No company matches '{value}'"))),
                }
            }
            AnchorEntity::Project => {
                let found = repo::project::find_by_label(tx.db(), value).await?;
                self.render_single_project(tx, found, value, purpose).await
            }
            AnchorEntity::Task => {
                let task = load::resolve_task(tx.db(), None, value).await?;
                self.render_task(tx, &task, purpose).await
            }
            AnchorEntity::Note => self.render_single_note(tx, value).await,
            AnchorEntity::Diagram => self.render_single_diagram(tx, value).await,
        }
    }

    pub async fn load_task(&self, project_label: &str, task_label: &str, purpose: SessionPurpose) -> Result<ContextRecord> {
        in_read!(&self.ctx, |tx| self.load_task_in(&tx, project_label, task_label, purpose).await)
    }

    pub async fn load_task_in(&self, tx: &Tx, project_label: &str, task_label: &str, purpose: SessionPurpose) -> Result<ContextRecord> {
        let task = load::resolve_task(tx.db(), Some(project_label), task_label).await?;
        self.render_task(tx, &task, purpose).await
    }

    /// The task's decisions as a context carries them, with no blank lines around: what a person reads in the console as the session reads it.
    pub async fn decisions_block(&self, task_id: Id) -> Result<String> {
        Ok(ContextRenderer.render_decisions(&self.decisions.list(task_id).await?).trim().to_string())
    }

    /// The developer every context opens with, empty until a person saves a profile.
    pub async fn developer(&self) -> Result<DeveloperProfileView> {
        self.developer.read().await
    }

    pub async fn developer_in(&self, tx: &Tx) -> Result<DeveloperProfileView> {
        self.developer.read_in(tx).await
    }

    /// The project and the task, as `/rk project:<label> task:<label>` loads them for this task.
    pub async fn for_task(&self, task_id: Id, purpose: SessionPurpose) -> Result<Vec<ContextRecord>> {
        in_read!(&self.ctx, |tx| self.for_task_in(&tx, task_id, purpose).await)
    }

    pub async fn for_task_in(&self, tx: &Tx, task_id: Id, purpose: SessionPurpose) -> Result<Vec<ContextRecord>> {
        let task = load::task_or_unknown(tx.db(), task_id).await?;
        let project = load::project_of(tx.db(), &task).await?;
        let mut records = vec![self.render_project(tx, &project, purpose).await?, self.render_task(tx, &task, purpose).await?];
        choose_principles(&mut records);
        Ok(records)
    }

    async fn load_anywhere(&self, tx: &Tx, value: &str, purpose: SessionPurpose) -> Result<ContextRecord> {
        let mut matches = Vec::new();
        if let Some(company) = repo::company::find_by_name(tx.db(), value).await? {
            matches.push(self.render_company(tx, &company).await?);
        }
        for project in repo::project::find_by_label(tx.db(), value).await? {
            matches.push(self.render_project(tx, &project, purpose).await?);
        }
        if let Some(task) = repo::task::find_by_code(tx.db(), value).await? {
            matches.push(self.render_task(tx, &task, purpose).await?);
        }
        if matches.is_empty() {
            return Err(RekallError::unknown_anchor(format!(
                "Nothing matches '{value}'. Known entities: {}",
                AnchorEntity::known_names()
            )));
        }
        if matches.len() > 1 {
            return Err(RekallError::ambiguous(value, matches.iter().map(|m| m.anchor.clone()).collect()));
        }
        Ok(matches.remove(0))
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/context/service/context_service_tests.rs"]
mod tests;
