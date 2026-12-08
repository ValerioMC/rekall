use std::path::PathBuf;

use rekall_kernel::{jstr, Id, InternalFailure, RekallError, Result};
use rekall_diagram::DiagramDocument;
use rekall_store::diagram;
use rekall_store::repository as repo;

use crate::commit::GitRepositoryInspector;
use crate::{in_read, Ctx};

use super::diagram_service::stored_document;
use crate::diagram::{
    DiagramDraft, DiagramDriftSummaryView, DiagramDriftView, DiagramFreshness, DiagramService, DiagramView, LinkDriftAudit, LinkDriftKind,
    LinkDriftView, ProjectFolder,
};

/// Measures how the code a diagram cites moved since the commit it was written at, and repairs
/// the drift that needs no reading: links whose lines only shifted.
#[derive(Clone)]
pub struct DiagramDriftService {
    ctx: Ctx,
    diagrams: DiagramService,
    repositories: GitRepositoryInspector,
}

impl DiagramDriftService {
    pub fn new(ctx: Ctx, diagrams: DiagramService, repositories: GitRepositoryInspector) -> Self {
        Self { ctx, diagrams, repositories }
    }

    pub async fn check(&self, diagram_id: Id) -> Result<DiagramDriftView> {
        let (row, folder) = self.load(diagram_id).await?;
        self.drift_of(&row, &stored_document(&row)?, folder).await
    }

    /// The drift of every diagram, or of one project's, newest first.
    pub async fn summaries(&self, project_id: Option<Id>) -> Result<Vec<DiagramDriftSummaryView>> {
        let rows = in_read!(&self.ctx, |tx| repo::diagram::list_summaries_newest_first(tx.db()).await)?;
        let mut summaries = Vec::new();
        for row in rows.iter().filter(|row| project_id.is_none_or(|project_id| row.project_id == project_id)) {
            summaries.push(DiagramDriftSummaryView::of(&self.check(row.id).await?));
        }
        Ok(summaries)
    }

    /// Moves every shifted link to its new lines and records the current `HEAD`. Refused while any
    /// drifted link needs more than new line numbers (that is a reconcile), and while the cited
    /// files carry changes not committed, which no commit could vouch for.
    pub async fn relink_shifted(&self, diagram_id: Id) -> Result<DiagramView> {
        let (row, folder) = self.load(diagram_id).await?;
        let mut document = stored_document(&row)?;
        let drift = self.drift_of(&row, &document, folder.clone()).await?;
        if !drift.can_relink_lines {
            return Err(RekallError::conflict(
                "Only a diagram whose drifted links all shifted can have its lines updated in place: reconcile it instead.",
            ));
        }
        relink(&mut document, &drift.drifted_links);
        let baseline = match &folder {
            Some(folder) => self.diagrams.baseline_commit(folder, &document).await,
            None => None,
        };
        if baseline.is_none() {
            return Err(RekallError::conflict(
                "The files this diagram cites have changes that are not committed: commit them, then update the shifted lines.",
            ));
        }
        self.diagrams
            .write(DiagramDraft {
                id: Some(row.id),
                project_id: row.project_id,
                task_id: row.task_id,
                title: row.title,
                question: row.question,
                document,
                commit_hash: baseline,
            })
            .await
    }

    /// The diagram and its project's folder, when one is set and still there.
    async fn load(&self, diagram_id: Id) -> Result<(diagram::Model, Option<PathBuf>)> {
        in_read!(&self.ctx, |tx| {
            let row = repo::diagram::require(tx.db(), diagram_id).await?;
            let project = repo::project::require(tx.db(), row.project_id).await?;
            let folder = project.repo_folder.as_deref().filter(|folder| !jstr::is_blank(folder)).map(|folder| PathBuf::from(jstr::strip(folder)));
            Ok::<_, RekallError>((row, folder.filter(|folder| folder.is_dir())))
        })
    }

    async fn drift_of(&self, row: &diagram::Model, document: &DiagramDocument, folder: Option<PathBuf>) -> Result<DiagramDriftView> {
        let Some(folder) = folder else {
            return Ok(view(row, None, Vec::new(), false));
        };
        let hunks = match &row.commit_hash {
            Some(commit) => self.repositories.hunks_since(&folder, commit, &LinkDriftAudit::cited_files(document)).await,
            None => None,
        };
        let current_head = self.repositories.head(&folder).await;
        let measured = hunks.is_some();
        let document = document.clone();
        let drifted = tokio::task::spawn_blocking(move || {
            let folder = ProjectFolder::open(&folder)?;
            Ok::<_, RekallError>(LinkDriftAudit::drifted_links(&folder, &document, hunks.as_ref()))
        })
        .await
        .map_err(|failed| RekallError::internal(InternalFailure::Background, failed))??;
        Ok(view(row, current_head, drifted, measured))
    }
}

/// `measured` says a diff since the recorded commit was read, so links that pass are fresh rather
/// than merely present.
fn view(row: &diagram::Model, current_head: Option<String>, drifted_links: Vec<LinkDriftView>, measured: bool) -> DiagramDriftView {
    let status = match (drifted_links.is_empty(), measured) {
        (false, _) => DiagramFreshness::Drifted,
        (true, true) => DiagramFreshness::Fresh,
        (true, false) => DiagramFreshness::Unverified,
    };
    let can_relink_lines = !drifted_links.is_empty() && drifted_links.iter().all(|link| matches!(link.kind, LinkDriftKind::Shifted { .. }));
    DiagramDriftView { diagram_id: row.id, status, commit_hash: row.commit_hash.clone(), current_head, can_relink_lines, drifted_links }
}

fn relink(document: &mut DiagramDocument, drifted: &[LinkDriftView]) {
    for link in drifted {
        let LinkDriftKind::Shifted { start_line, end_line } = link.kind else { continue };
        let source = document.sheets.get_mut(link.sheet).and_then(|sheet| sheet.links.get_mut(&link.key)).and_then(|sources| sources.get_mut(link.source_index));
        let Some(source) = source else { continue };
        source.start_line = Some(start_line);
        if source.end_line.is_some() {
            source.end_line = Some(end_line);
        }
    }
}
