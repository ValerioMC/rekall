use rekall_kernel::{Id, Instant};
use rekall_store::knowledge_change;
use rekall_store::{KnowledgeAction, KnowledgeChangeState, KnowledgeChangeStatus, KnowledgeSnapshot, KnowledgeSubject};
use serde::Serialize;

/// A proposed change as read. `title` is what its record is called now, or would be for an add.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeChangeView {
    pub id: Id,
    pub project_id: Id,
    pub subject: KnowledgeSubject,
    pub action: KnowledgeAction,
    pub title: String,
    pub before: Option<KnowledgeSnapshot>,
    pub after: Option<KnowledgeSnapshot>,
    pub reason: String,
    pub source_task_codes: Vec<String>,
    pub state: KnowledgeChangeState,
    pub status: KnowledgeChangeStatus,
    /// The restructure the change came from; the changes of one call share it.
    pub run_id: Option<Id>,
    pub created_at: Instant,
    pub updated_at: Instant,
    pub decided_at: Option<Instant>,
    pub kept_at: Option<Instant>,
    pub reverted_at: Option<Instant>,
}

impl KnowledgeChangeView {
    /// What a writer calls the kind of record the change is about.
    pub fn subject_word(&self) -> &'static str {
        match self.subject {
            KnowledgeSubject::Page => "page",
            KnowledgeSubject::Coordinate => "entry",
            KnowledgeSubject::Blueprint => "blueprint",
            KnowledgeSubject::Component => "component",
        }
    }

    pub fn of(row: &knowledge_change::Model) -> Self {
        Self {
            id: row.id,
            project_id: row.project_id,
            subject: row.subject,
            action: row.action,
            title: row.before_snapshot.as_ref().or(row.after_snapshot.as_ref()).map_or_else(|| row.target_key.clone(), title_of),
            before: row.before_snapshot.clone(),
            after: row.after_snapshot.clone(),
            reason: row.reason.clone(),
            source_task_codes: row.source_task_codes.0.clone(),
            state: row.state,
            status: row.status(),
            run_id: row.run_id,
            created_at: row.created_at,
            updated_at: row.updated_at,
            decided_at: row.decided_at,
            kept_at: row.kept_at,
            reverted_at: row.reverted_at,
        }
    }
}

fn title_of(snapshot: &KnowledgeSnapshot) -> String {
    match snapshot {
        KnowledgeSnapshot::Page(page) => page.title.clone(),
        KnowledgeSnapshot::Coordinate(entry) if entry.environment.is_empty() => entry.name.clone(),
        KnowledgeSnapshot::Coordinate(entry) => format!("{} ({})", entry.name, entry.environment),
        KnowledgeSnapshot::Blueprint(_) => "Blueprint".to_string(),
        KnowledgeSnapshot::Component(component) => component.name.clone(),
    }
}
