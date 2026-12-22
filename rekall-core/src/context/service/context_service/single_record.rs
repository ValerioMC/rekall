//! A note and a diagram, each loaded by an anchor made of its id.

use std::sync::LazyLock;

use regex::Regex;
use rekall_diagram::DocumentCodec;
use rekall_kernel::{jstr, InternalFailure, RekallError, Result};
use rekall_store::document::ANCHOR_ID_LENGTH;
use rekall_store::diagram;
use rekall_store::repository as repo;

use crate::context::{ContextDiagramView, ContextRecord, DocumentView};
use crate::Tx;

use super::ContextService;

impl ContextService {
    /// A note loaded by its own anchor: the id's first eight characters or more. Fewer is
    /// refused, since a shorter prefix stops being unique long before it stops looking like one.
    pub(super) async fn render_single_note(&self, tx: &Tx, value: &str) -> Result<ContextRecord> {
        let Some(prefix) = id_prefix(value) else {
            return Err(RekallError::unknown_anchor(format!(
                "'{value}' is not a note anchor. A note is loaded by the anchor its task's context gives, \
                 `note:` and the first {ANCHOR_ID_LENGTH} characters of its id."
            )));
        };
        let found = repo::document::find_by_anchor_prefix(tx.db(), &prefix).await?;
        if found.is_empty() {
            return Err(RekallError::unknown_anchor(format!("No note matches '{value}'")));
        }
        if found.len() > 1 {
            return Err(RekallError::ambiguous(value, found.iter().map(|d| d.anchor()).collect()));
        }
        let note = &found[0];
        let task = repo::task::require(tx.db(), note.task_id).await?;
        Ok(ContextRecord {
            kind: "Note".into(),
            label: note.title.clone(),
            anchor: note.anchor(),
            fields: vec![("kind".into(), note.kind.clone())],
            related: vec![format!("task:{}", task.code)],
            documents: vec![DocumentView::of(note).in_full()],
            ..Default::default()
        })
    }

    /// A diagram loaded by its id or the first eight characters of it, for a session that
    /// reconciles it: what it answers, where it is stored, the commit it was written at and its
    /// document. The drift is added by `load`.
    pub(super) async fn render_single_diagram(&self, tx: &Tx, value: &str) -> Result<ContextRecord> {
        let Some(prefix) = id_prefix(value) else {
            return Err(RekallError::unknown_anchor(format!(
                "'{value}' is not a diagram anchor. A diagram is loaded as `diagram:` and its id, or the first {ANCHOR_ID_LENGTH} \
                 characters of it or more."
            )));
        };
        let mut found = repo::diagram::find_by_id_prefix(tx.db(), &prefix).await?;
        if found.is_empty() {
            return Err(RekallError::unknown_anchor(format!("No diagram matches '{value}'")));
        }
        if found.len() > 1 {
            return Err(RekallError::ambiguous(value, found.iter().map(|row| format!("diagram:{}", row.id)).collect()));
        }
        let row = found.remove(0);
        let project = repo::project::require(tx.db(), row.project_id).await?;
        let mut related = vec![project.anchor()];
        if let Some(task_id) = row.task_id {
            related.push(repo::task::require(tx.db(), task_id).await?.anchor());
        }
        Ok(ContextRecord {
            kind: "Diagram".into(),
            label: row.title.clone(),
            anchor: format!("diagram:{}", row.id),
            fields: diagram_fields(&row),
            related,
            diagram: Some(diagram_view(&row)?),
            ..Default::default()
        })
    }
}

/// An id prefix as an anchor carries it: lowercase hex of at least eight characters. Fewer is
/// refused, since a shorter prefix stops being unique long before it stops looking like one.
fn id_prefix(value: &str) -> Option<String> {
    static HEX: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[0-9a-f-]+$").expect("a valid pattern"));
    let prefix = jstr::strip(value).to_lowercase();
    (jstr::len(&prefix) >= ANCHOR_ID_LENGTH && HEX.is_match(&prefix)).then_some(prefix)
}

fn diagram_fields(row: &diagram::Model) -> Vec<(String, String)> {
    let commit = row.commit_hash.as_ref().map_or_else(
        || "none (written before commit tracking, or over changes that were not committed)".to_string(),
        |hash| format!("`{hash}`"),
    );
    vec![
        ("id".into(), format!("`{}`", row.id)),
        ("question".into(), row.question.clone()),
        ("walkthrough".into(), if row.walkthrough { "yes" } else { "no" }.into()),
        ("commit".into(), commit),
    ]
}

fn diagram_view(row: &diagram::Model) -> Result<ContextDiagramView> {
    let document = DocumentCodec::parse(&row.document_json)
        .map_err(|error| RekallError::internal(InternalFailure::CorruptData, format!("Diagram {}: {error}", row.id)))?;
    Ok(ContextDiagramView {
        id: row.id,
        walkthrough: row.walkthrough,
        explanation_missing: row.walkthrough && document.explanation.is_none(),
        document_json: row.document_json.clone(),
        drift: None,
    })
}
