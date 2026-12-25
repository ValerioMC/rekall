use rekall_kernel::Id;
use serde::Serialize;

/// Where a project takes a group of principles from.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PrincipleOrigin {
    /// A shared set, adopted whole or only picked from.
    Set { id: Id, name: String, language: Option<String>, general: bool, adopted: bool },
    /// The project itself: principles no other project sees.
    Project,
}
