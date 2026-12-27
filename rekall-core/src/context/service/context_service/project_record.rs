//! A company and a project as records: each in full on its own, and shortened when reached from a
//! record below it.

use rekall_kernel::{InternalFailure, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{company, project};

use crate::component::ProjectComponentView;
use crate::connection::ConnectionView;
use crate::context::rule::record_fields::project_fields;
use crate::context::{CarriedPrinciples, ContextRecord, SessionPurpose};
use crate::Tx;

use super::ContextService;

impl ContextService {
    pub(super) async fn render_company(&self, tx: &Tx, company: &company::Model) -> Result<ContextRecord> {
        let projects = repo::project::list_of_company(tx.db(), company.id).await?;
        Ok(ContextRecord {
            kind: "Company".into(),
            label: company.name.clone(),
            anchor: format!("company:{}", company.name),
            related: projects.iter().map(project::Model::anchor).collect(),
            description: company.description.clone(),
            ..Default::default()
        })
    }

    pub(super) async fn render_single_project(
        &self,
        tx: &Tx,
        found: Vec<project::Model>,
        value: &str,
        purpose: SessionPurpose,
    ) -> Result<ContextRecord> {
        if found.is_empty() {
            return Err(RekallError::unknown_anchor(format!("No project matches '{value}'")));
        }
        if found.len() > 1 {
            let mut candidates = Vec::new();
            for project in &found {
                let company = company_of(tx, project).await?;
                candidates.push(format!("company:{}", company.name));
            }
            return Err(RekallError::ambiguous(value, candidates));
        }
        self.render_project(tx, &found[0], purpose).await
    }

    pub(super) async fn render_project(&self, tx: &Tx, project: &project::Model, purpose: SessionPurpose) -> Result<ContextRecord> {
        let company = company_of(tx, project).await?;
        let tasks = repo::task::list_of_project(tx.db(), project.id).await?;
        let components = repo::project_component::list_of_project(tx.db(), project.id).await?;
        let connections = repo::project_connection::list_of_project(tx.db(), project.id).await?;
        let sections = repo::project_section::list_of_project(tx.db(), project.id).await?;
        let principles = self.principles.of_project_in(tx, project.id).await?;
        Ok(ContextRecord {
            kind: "Project".into(),
            label: project.title.clone(),
            anchor: project.anchor(),
            fields: project_fields(project),
            references: vec![self.referenced_company(tx, &company).await?],
            related: tasks.iter().map(|t| format!("task:{}", t.code)).collect(),
            components: components.iter().map(ProjectComponentView::of).collect(),
            connections: connections.iter().map(|(binding, connection)| ConnectionView::of(binding, connection)).collect(),
            principles: CarriedPrinciples::to(purpose, principles),
            blueprint: project.blueprint_markdown.clone(),
            sections: sections.into_iter().map(|section| section.title).collect(),
            description: project.description.clone(),
            ..Default::default()
        })
    }

    /// A project reached from one of its tasks: in full, but with no list of the tasks around it.
    pub(super) async fn referenced_project(&self, tx: &Tx, project: &project::Model, purpose: SessionPurpose) -> Result<ContextRecord> {
        let full = Box::pin(self.render_project(tx, project, purpose)).await?;
        Ok(ContextRecord { related: Vec::new(), steps: Vec::new(), commits: Vec::new(), wrapup: None, ..full })
    }

    /// A company reached from one of its projects: in full, with no list of its other projects.
    async fn referenced_company(&self, tx: &Tx, company: &company::Model) -> Result<ContextRecord> {
        let full = self.render_company(tx, company).await?;
        Ok(ContextRecord { references: Vec::new(), related: Vec::new(), steps: Vec::new(), commits: Vec::new(), wrapup: None, ..full })
    }
}

async fn company_of(tx: &Tx, project: &project::Model) -> Result<company::Model> {
    repo::company::find_by_id(tx.db(), project.company_id)
        .await?
        .ok_or_else(|| RekallError::internal(InternalFailure::Integrity, format!("Project {} has no company", project.id)))
}
