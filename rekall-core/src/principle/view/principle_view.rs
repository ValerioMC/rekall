use rekall_kernel::Id;
use rekall_store::principle;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleView {
    pub id: Id,
    pub title: String,
    pub body_markdown: String,
}

impl PrincipleView {
    pub fn of(principle: &principle::Model) -> Self {
        Self { id: principle.id, title: principle.title.clone(), body_markdown: principle.body_markdown.clone() }
    }
}
