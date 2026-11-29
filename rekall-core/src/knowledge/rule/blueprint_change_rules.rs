//! How a proposed blueprint change is read against the project's blueprint.

use rekall_kernel::{RekallError, Result};
use rekall_store::project::{self, BLUEPRINT_MAX_CHARACTERS};
use rekall_store::{BlueprintSnapshot, KnowledgeAction, KnowledgeSnapshot, KnowledgeSubject};

use crate::knowledge::{BlueprintEdit, DraftedChange};
use crate::text_rule;

const TARGET_KEY: &str = "Blueprint";

/// The blueprint as it is now, empty when the project has none.
pub fn current(project: &project::Model) -> BlueprintSnapshot {
    BlueprintSnapshot { markdown: project.blueprint_markdown.clone().unwrap_or_default() }
}

pub(in crate::knowledge) fn drafted(project: &project::Model, edit: &BlueprintEdit) -> Result<DraftedChange> {
    if edit.action != KnowledgeAction::Rewrite {
        return Err(RekallError::illegal("The blueprint can only be rewritten: every project has one, and it is never removed."));
    }
    let body = text_rule::present(edit.body.as_deref()).ok_or_else(|| RekallError::illegal("A blueprint rewrite needs its `body`."))?;
    let markdown = text_rule::within(body, BLUEPRINT_MAX_CHARACTERS, |length| {
        format!("A blueprint is capped at {BLUEPRINT_MAX_CHARACTERS} characters and this one is {length}. Shorten it.")
    })?;
    Ok(DraftedChange {
        subject: KnowledgeSubject::Blueprint,
        action: edit.action,
        target_key: TARGET_KEY.to_string(),
        before: Some(KnowledgeSnapshot::Blueprint(current(project))),
        after: Some(KnowledgeSnapshot::Blueprint(BlueprintSnapshot { markdown })),
    })
}
