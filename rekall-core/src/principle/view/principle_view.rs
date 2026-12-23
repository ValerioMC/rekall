use rekall_kernel::Id;
use rekall_store::principle;
use rekall_store::repository::equals_ignore_case;
use serde::Serialize;

use crate::principle::rule::title_rules::kept;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleView {
    pub id: Id,
    pub title: String,
    pub body_markdown: String,
}

impl PrincipleView {
    pub fn is_titled(&self, title: &str) -> bool {
        equals_ignore_case(&self.title, &kept(Some(title)))
    }

    pub fn of(principle: &principle::Model) -> Self {
        Self { id: principle.id, title: principle.title.clone(), body_markdown: principle.body_markdown.clone() }
    }
}
