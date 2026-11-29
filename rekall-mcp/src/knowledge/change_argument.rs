use rekall_core::knowledge::{
    BlueprintEdit, ComponentEdit, CoordinateEdit, KnowledgeAction, KnowledgeSubject, PageEdit, ProposedChange, ProposedEdit,
};
use serde::Deserialize;

use crate::protocol::ToolError;

/// One change as a session sends it: every subject's fields in one object, read by its `subject`.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ChangeArgument {
    subject: String,
    action: String,
    reason: Option<String>,
    #[serde(default)]
    sources: Vec<String>,
    title: Option<String>,
    new_title: Option<String>,
    area: Option<String>,
    body: Option<String>,
    page: Option<String>,
    name: Option<String>,
    environment: Option<String>,
    address: Option<String>,
    note: Option<String>,
    connection: Option<String>,
    folder: Option<String>,
    summary: Option<String>,
    description: Option<String>,
}

impl ChangeArgument {
    pub(super) fn into_change(self) -> Result<ProposedChange, ToolError> {
        let subject = subject_of(&self.subject)?;
        let action = action_of(&self.action)?;
        let edit = match subject {
            KnowledgeSubject::Page => ProposedEdit::Page(PageEdit {
                action,
                title: self.title,
                new_title: self.new_title,
                area: self.area,
                body: self.body,
            }),
            KnowledgeSubject::Coordinate => ProposedEdit::Coordinate(CoordinateEdit {
                action,
                name: self.name,
                environment: self.environment,
                page: self.page,
                address: self.address,
                note: self.note,
                connection: self.connection,
            }),
            KnowledgeSubject::Blueprint => ProposedEdit::Blueprint(BlueprintEdit { action, body: self.body }),
            KnowledgeSubject::Component => ProposedEdit::Component(ComponentEdit {
                action,
                name: self.name,
                folder: self.folder,
                summary: self.summary,
                description: self.description,
            }),
        };
        Ok(ProposedChange { edit, reason: self.reason, sources: self.sources })
    }
}

fn subject_of(text: &str) -> Result<KnowledgeSubject, ToolError> {
    match text.trim().to_ascii_lowercase().as_str() {
        "page" => Ok(KnowledgeSubject::Page),
        "entry" => Ok(KnowledgeSubject::Coordinate),
        "blueprint" => Ok(KnowledgeSubject::Blueprint),
        "component" => Ok(KnowledgeSubject::Component),
        _ => Err(ToolError::Illegal(format!("'subject' is page, entry, blueprint or component, and '{text}' is none of them"))),
    }
}

fn action_of(text: &str) -> Result<KnowledgeAction, ToolError> {
    match text.trim().to_ascii_lowercase().as_str() {
        "add" => Ok(KnowledgeAction::Add),
        "rewrite" => Ok(KnowledgeAction::Rewrite),
        "remove" => Ok(KnowledgeAction::Remove),
        _ => Err(ToolError::Illegal(format!("'action' is add, rewrite or remove, and '{text}' is none of them"))),
    }
}
