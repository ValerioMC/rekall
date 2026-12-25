use rekall_kernel::Id;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleImportHeldView {
    pub id: Id,
    pub topic: String,
    pub body_markdown: String,
    pub other_projects: Vec<String>,
}
