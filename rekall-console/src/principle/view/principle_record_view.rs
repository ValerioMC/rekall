use rekall_kernel::{Id, Instant};
use rekall_store::principle;
use serde::Serialize;

/// A principle as written: owned by a set, or by a project.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleRecordView {
    pub id: Id,
    pub set_id: Option<Id>,
    pub project_id: Option<Id>,
    pub topic_id: Id,
    pub title: String,
    pub body_markdown: String,
    pub updated_at: Instant,
}

impl PrincipleRecordView {
    pub fn of(principle: principle::Model) -> Self {
        Self {
            id: principle.id,
            set_id: principle.set_id,
            project_id: principle.project_id,
            topic_id: principle.topic_id,
            title: principle.title,
            body_markdown: principle.body_markdown,
            updated_at: principle.updated_at,
        }
    }
}
