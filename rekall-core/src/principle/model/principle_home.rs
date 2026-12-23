use crate::ProjectRef;

/// Where a session's principle belongs.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PrincipleHome {
    /// A shared set, by name; the description is used only when the set is created.
    Set { name: String, description: Option<String> },
    /// One project, which no other project sees it from.
    Project(ProjectRef),
}
