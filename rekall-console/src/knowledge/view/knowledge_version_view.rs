use rekall_kernel::{Id, Instant};
use rekall_store::{knowledge_version, KnowledgeSubject, VersionSnapshot};
use serde::Serialize;

/// An earlier state of a record, with why and when it was replaced.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeVersionView {
    pub id: Id,
    pub project_id: Id,
    pub subject: KnowledgeSubject,
    pub record_id: Id,
    pub snapshot: VersionSnapshot,
    pub reason: String,
    pub source_task_codes: Vec<String>,
    pub created_at: Instant,
}

impl KnowledgeVersionView {
    pub fn of(row: knowledge_version::Model) -> Self {
        Self {
            id: row.id,
            project_id: row.project_id,
            subject: row.subject,
            record_id: row.record_id,
            snapshot: row.snapshot,
            reason: row.reason,
            source_task_codes: row.source_task_codes.0,
            created_at: row.created_at,
        }
    }
}
