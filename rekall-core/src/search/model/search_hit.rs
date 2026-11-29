use rekall_kernel::Id;
use rekall_store::{project, project_section, section_coordinate, task};
use serde::Serialize;

use crate::search::SearchHitKind;

/// One place a search term was found: a text on a task, or a page or entry of a project's knowledge.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub kind: SearchHitKind,
    pub project_id: Id,
    /// The task to open: the one the text is on, or for a note the first task it is on.
    pub task_id: Option<Id>,
    pub step_id: Option<Id>,
    pub document_id: Option<Id>,
    /// The page found, or the page the entry found sits on.
    pub page_id: Option<Id>,
    pub entry_id: Option<Id>,
    pub title: String,
    /// The anchor of the task the text is on, for a note the one it opens on; the project's for a page or an entry.
    pub r#where: String,
    /// What `rekall_context` takes to load the text: the note's own anchor for a note, else `where`.
    #[serde(skip)]
    pub context_anchor: String,
    /// The title `rekall_read_sections` takes to read a page or an entry's page.
    #[serde(skip)]
    pub page_title: Option<String>,
    pub excerpt: String,
}

impl SearchHit {
    pub(in crate::search) fn on_task(kind: SearchHitKind, task: &task::Model, title: String, excerpt: String) -> Self {
        let anchor = task.anchor();
        Self {
            kind,
            project_id: task.project_id,
            task_id: Some(task.id),
            step_id: None,
            document_id: None,
            page_id: None,
            entry_id: None,
            title,
            r#where: anchor.clone(),
            context_anchor: anchor,
            page_title: None,
            excerpt,
        }
    }

    pub(in crate::search) fn page(project: &project::Model, page: &project_section::Model, excerpt: String) -> Self {
        Self::in_knowledge(SearchHitKind::Page, project, page, page.title.clone(), excerpt)
    }

    pub(in crate::search) fn entry(
        project: &project::Model,
        page: &project_section::Model,
        entry: &section_coordinate::Model,
        excerpt: String,
    ) -> Self {
        let hit = Self::in_knowledge(SearchHitKind::Entry, project, page, entry.name.clone(), excerpt);
        Self { entry_id: Some(entry.id), ..hit }
    }

    fn in_knowledge(
        kind: SearchHitKind,
        project: &project::Model,
        page: &project_section::Model,
        title: String,
        excerpt: String,
    ) -> Self {
        Self {
            kind,
            project_id: project.id,
            task_id: None,
            step_id: None,
            document_id: None,
            page_id: Some(page.id),
            entry_id: None,
            title,
            r#where: project.anchor(),
            context_anchor: project.anchor(),
            page_title: Some(page.title.clone()),
            excerpt,
        }
    }
}
