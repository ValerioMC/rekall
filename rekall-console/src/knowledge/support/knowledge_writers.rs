use crate::catalog::ProjectService;
use crate::component::ProjectComponentCatalogService;
use crate::section::{CoordinateService, ProjectSectionCatalogService, SectionContextService};

/// The services of the records a knowledge base is made of, through which accepting and restoring
/// write them.
#[derive(Clone)]
pub struct KnowledgeWriters {
    pub pages: ProjectSectionCatalogService,
    pub contexts: SectionContextService,
    pub coordinates: CoordinateService,
    pub components: ProjectComponentCatalogService,
    pub projects: ProjectService,
}
