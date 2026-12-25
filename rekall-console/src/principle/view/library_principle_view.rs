use rekall_kernel::{Id, Instant};
use rekall_store::principle;
use serde::Serialize;

use crate::principle::PrincipleUseView;

/// A shared principle as the library shows it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryPrincipleView {
    pub id: Id,
    pub topic_id: Id,
    pub title: String,
    pub body_markdown: String,
    pub created_at: Instant,
    pub updated_at: Instant,
    pub used_by: Vec<PrincipleUseView>,
    pub left_out_by: Vec<PrincipleUseView>,
}

impl LibraryPrincipleView {
    pub fn of(principle: principle::Model, used_by: Vec<PrincipleUseView>, left_out_by: Vec<PrincipleUseView>) -> Self {
        Self {
            id: principle.id,
            topic_id: principle.topic_id,
            title: principle.title,
            body_markdown: principle.body_markdown,
            created_at: principle.created_at,
            updated_at: principle.updated_at,
            used_by,
            left_out_by,
        }
    }
}
