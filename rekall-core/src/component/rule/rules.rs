//! What every writer of a component holds to, so a session and the console refuse the same things.

use std::path::Path;

use rekall_kernel::{jstr, RekallError, Result};
use rekall_store::project;
use rekall_store::project_component::{DESCRIPTION_MAX_CHARACTERS, NAME_MAX_CHARACTERS, SUMMARY_MAX_CHARACTERS};

use crate::component::{ComponentDraft, ComponentText};
use crate::text_rule;

/// The folder as stored: stripped, present, and without a trailing separator.
pub fn folder(folder: Option<&str>) -> Result<String> {
    let folder = text_rule::present(folder).ok_or_else(|| RekallError::illegal("A component needs a folder."))?;
    let trimmed = folder.trim_end_matches(['/', '\\']);
    Ok(if trimmed.is_empty() { folder } else { trimmed }.to_string())
}

pub fn name(name: Option<&str>) -> Result<String> {
    let name = text_rule::present(name).ok_or_else(|| RekallError::illegal("A component needs a name."))?;
    text_rule::within(name, NAME_MAX_CHARACTERS, |length| {
        format!("A component's name is capped at {NAME_MAX_CHARACTERS} characters and this one is {length}.")
    })
}

/// What every context carries, so a session's summary has to be there and short.
pub fn written_summary(summary: Option<&str>) -> Result<String> {
    let summary = text_rule::present(summary).ok_or_else(|| RekallError::illegal("A component needs a summary: a few sentences saying what it is for."))?;
    text_rule::within(summary, SUMMARY_MAX_CHARACTERS, |length| {
        format!("A summary is capped at {SUMMARY_MAX_CHARACTERS} characters and this one is {length}. The detail belongs in the description.")
    })
}

pub fn written_description(description: Option<&str>) -> Result<String> {
    let description = text_rule::present(description).ok_or_else(|| RekallError::illegal("A component needs a description."))?;
    text_rule::within(description, DESCRIPTION_MAX_CHARACTERS, |length| {
        format!("A description is capped at {DESCRIPTION_MAX_CHARACTERS} characters and this one is {length}. Shorten it.")
    })
}

/// A relative folder is taken from the project's.
pub fn absolute_folder(project: &project::Model, folder: &str) -> String {
    match project.repo_folder.as_deref() {
        Some(root) if !Path::new(folder).is_absolute() => Path::new(root).join(folder).to_string_lossy().into_owned(),
        _ => folder.to_string(),
    }
}

/// A session's component as it would be stored: every field present and within its cap.
pub fn written(project: &project::Model, draft: &ComponentDraft<'_>) -> Result<ComponentText> {
    Ok(ComponentText {
        name: name(draft.name)?,
        folder: absolute_folder(project, &folder(draft.folder)?),
        summary: written_summary(draft.summary)?,
        description: written_description(draft.description)?,
    })
}

/// The component a session's write is about: the one named `name`, else the one holding `folder`.
/// `identity` reads a candidate's name and folder.
pub fn matching<'a, C>(components: &'a [C], name: &str, folder: &str, identity: impl Fn(&C) -> (&str, &str)) -> Option<&'a C> {
    components
        .iter()
        .find(|component| is_same_name(identity(component).0, name))
        .or_else(|| components.iter().find(|component| identity(component).1 == folder))
}

pub fn is_same_name(left: &str, right: &str) -> bool {
    jstr::equals_ignore_case(jstr::strip(left), jstr::strip(right))
}

#[cfg(test)]
#[path = "../../../tests/unit/component/rule/rules_tests.rs"]
mod tests;
