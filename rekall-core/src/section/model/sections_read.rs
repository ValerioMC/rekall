use crate::section::{CoordinateView, ProjectSectionView, SectionContextView};

/// What a session's read came to: the project, its contexts, either every section in order or the
/// one it asked for by title, and the entries of the sections it holds.
#[derive(Clone, Debug)]
pub struct SectionsRead {
    pub project_anchor: String,
    pub contexts: Vec<SectionContextView>,
    pub sections: Vec<ProjectSectionView>,
    pub coordinates: Vec<CoordinateView>,
    pub asked_for_one: bool,
}
