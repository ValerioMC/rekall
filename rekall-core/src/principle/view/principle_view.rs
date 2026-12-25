use rekall_kernel::{Id, Instant};
use rekall_store::{principle, principle_topic};
use rekall_store::repository::equals_ignore_case;
use serde::Serialize;

use crate::principle::rule::title_rules::kept;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleView {
    pub id: Id,
    pub topic_id: Id,
    pub topic: String,
    pub title: String,
    pub body_markdown: String,
    pub created_at: Instant,
    pub updated_at: Instant,
}

impl PrincipleView {
    pub fn is_titled(&self, title: &str) -> bool {
        equals_ignore_case(&self.title, &kept(Some(title)))
    }

    pub fn of(principle: &principle::Model, topic: &principle_topic::Model) -> Self {
        Self {
            id: principle.id,
            topic_id: topic.id,
            topic: topic.name.clone(),
            title: principle.title.clone(),
            body_markdown: principle.body_markdown.clone(),
            created_at: principle.created_at,
            updated_at: principle.updated_at,
        }
    }
}
