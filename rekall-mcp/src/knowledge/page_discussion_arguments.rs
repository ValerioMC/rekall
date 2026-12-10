use rekall_core::{knowledge::PageDiscussionTarget, ProjectRef};
use rekall_kernel::{jstr, RekallError};
use serde::Deserialize;
use serde_json::Value;

use crate::protocol::{ToolError, ToolSchema};
use crate::tool::{told, Anchor, AnchoredProject, Arguments};

pub(super) fn discussion_schema() -> ToolSchema {
    ToolSchema::object()
        .required_string(
            "anchors",
            "One project anchor such as project:vega. Include its company if the label is ambiguous.",
        )
        .required_object(
            "target",
            "One saved page (`{\"kind\":\"page\",\"id\":\"<uuid>\"}`) or standalone waiting proposal (`{\"kind\":\"change\",\"id\":\"<uuid>\"}`).",
        )
}

pub(super) fn discussion_target(args: &Arguments<'_>) -> Result<(ProjectRef, PageDiscussionTarget), ToolError> {
    let anchors = Anchor::parse_all(Some(required_text(args, "anchors")?))?;
    let project = AnchoredProject::alone(&anchors)
        .ok_or_else(|| ToolError::Illegal("Pass one project anchor, with a company anchor if needed.".into()))?;
    let value = args
        .value("target")
        .ok_or_else(|| ToolError::Illegal("'target' is required".into()))?;
    let target = PageDiscussionTarget::deserialize(value)
        .map_err(|error| ToolError::Illegal(format!("'target' must name one page or change UUID: {error}")))?;
    Ok((project, target))
}

pub(super) fn required_text<'a>(args: &Arguments<'a>, name: &str) -> Result<&'a str, ToolError> {
    args.value(name)
        .and_then(Value::as_str)
        .filter(|text| !jstr::is_blank(text))
        .ok_or_else(|| ToolError::Illegal(format!("'{name}' must be a non-empty string.")))
}

pub(super) fn discussion_error(error: RekallError) -> ToolError {
    match error {
        RekallError::NotFound(message) | RekallError::Conflict(message) => ToolError::Failure(message),
        RekallError::IllegalArgument(message) => ToolError::Illegal(message),
        other => told(other, ". Qualify it with its company anchor."),
    }
}

#[cfg(test)]
#[path = "../../tests/unit/knowledge/page_discussion_tool_tests.rs"]
mod tests;
