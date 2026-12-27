use rekall_core::principle::Recognition;
use rekall_kernel::Id;
use rekall_store::principle_set;
use serde::Serialize;

use crate::principle::{LibraryPrincipleView, PrincipleUseView};

/// A language or framework with its principles and the projects that use any of it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleSetView {
    pub id: Id,
    pub parent_id: Option<Id>,
    pub name: String,
    pub description: Option<String>,
    pub general: bool,
    pub file_patterns: Vec<String>,
    pub package_names: Vec<String>,
    pub principles: Vec<LibraryPrincipleView>,
    pub used_by: Vec<PrincipleUseView>,
}

impl PrincipleSetView {
    pub fn of(set: principle_set::Model, principles: Vec<LibraryPrincipleView>, used_by: Vec<PrincipleUseView>) -> Self {
        let Recognition { file_patterns, package_names } = Recognition::of(&set);
        Self {
            id: set.id,
            parent_id: set.parent_id,
            name: set.name,
            description: set.description,
            general: set.general,
            file_patterns,
            package_names,
            principles,
            used_by,
        }
    }
}
