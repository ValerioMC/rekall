use serde::Serialize;

use crate::principle::ProjectPrinciplesView;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleImportView {
    pub added: usize,
    pub rewritten: usize,
    pub kept: usize,
    pub principles: ProjectPrinciplesView,
}
