use crate::ProjectRef;

/// Where a session's principle belongs.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PrincipleHome {
    /// A shared language, or a framework inside it, by name; the description is used only for
    /// what gets created, the framework when both do.
    Set { language: String, framework: Option<String>, description: Option<String> },
    /// One project, which no other project sees it from.
    Project(ProjectRef),
}
