use crate::knowledge::KnowledgeChangeView;
use crate::section::{CoordinateView, ProjectSectionView, SectionContextView};

/// What a project's knowledge base says now, and the changes waiting to alter it.
#[derive(Clone, Debug)]
pub struct KnowledgeBaseView {
    pub project_anchor: String,
    pub areas: Vec<SectionContextView>,
    pub pages: Vec<ProjectSectionView>,
    pub entries: Vec<CoordinateView>,
    pub components: Vec<String>,
    pub waiting: Vec<KnowledgeChangeView>,
}
