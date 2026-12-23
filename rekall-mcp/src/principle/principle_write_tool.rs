use async_trait::async_trait;
use rekall_core::principle::{PrincipleAuthoringService, PrincipleDraft, PrincipleHome, PrincipleWritten, PrincipleWrittenHome};
use rekall_kernel::RekallError;
use serde_json::Value;

use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, AnchoredProject, Arguments};

/// Lets a session add or rewrite one principle, shared or a project's own. It deletes none and
/// changes no project's choice.
pub struct PrincipleWriteTool {
    principles: PrincipleAuthoringService,
}

impl PrincipleWriteTool {
    pub fn new(principles: PrincipleAuthoringService) -> Self {
        Self { principles }
    }
}

#[async_trait]
impl McpTool for PrincipleWriteTool {
    fn name(&self) -> &'static str {
        "rekall_principle"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::PRINCIPLE
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .optional_string("set", "The shared set to write into, by name; a missing one is created. Not with `anchors`.")
            .optional_string("set_description", "What the set is for, up to 500 characters; used only when the set is created.")
            .optional_string("anchors", "`project:vega`, for a principle of that project alone. Not with `set`.")
            .required_string("title", "What the rule is about, in plain words.")
            .required_string("body", "The whole rule, in markdown.")
            .optional_boolean("replace", "`true` rewrites the principle already under that title there; without it a taken title is refused.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let draft = draft_of(&Arguments::of(arguments))?;
        let written = self.principles.write(draft).await.map_err(refusal)?;
        Ok(report(&written))
    }
}

fn draft_of(args: &Arguments) -> Result<PrincipleDraft, ToolError> {
    Ok(PrincipleDraft {
        home: home_of(args)?,
        title: args.required_string("title")?,
        body_markdown: args.required_string("body")?,
        replace: args.flag("replace"),
    })
}

fn home_of(args: &Arguments) -> Result<PrincipleHome, ToolError> {
    match (args.optional_string("set"), args.optional_string("anchors")) {
        (Some(name), None) => Ok(PrincipleHome::Set { name, description: args.optional_string("set_description") }),
        (None, Some(anchors)) => Ok(PrincipleHome::Project(AnchoredProject::from(&Anchor::parse_all(Some(&anchors))?)?.project)),
        _ => Err(ToolError::Failure("Pass exactly one of `set`, for a shared principle, and `anchors`, for a project's own.".into())),
    }
}

/// A taken title is something the session can act on, so it reads as a refusal like any other.
fn refusal(error: RekallError) -> ToolError {
    match error {
        RekallError::Conflict(message) => ToolError::Failure(message),
        other => told(other, ""),
    }
}

fn report(written: &PrincipleWritten) -> String {
    let PrincipleWritten { title, body_characters, replaced, .. } = written;
    let verb = if *replaced { "rewritten in" } else { "added to" };
    let place = match &written.home {
        PrincipleWrittenHome::Set { name, created: true } => format!("the new set \"{name}\""),
        PrincipleWrittenHome::Set { name, created: false } => format!("the set \"{name}\""),
        PrincipleWrittenHome::Project { anchor } => format!("`{anchor}`"),
    };
    let reach = match &written.home {
        PrincipleWrittenHome::Set { .. } => " A project receives it once a person adopts the set or picks it in the console.",
        PrincipleWrittenHome::Project { .. } => " Every session of that project receives it from now on.",
    };
    format!("Principle \"{title}\" {verb} {place} ({body_characters} characters).{reach}")
}

#[cfg(test)]
#[path = "../../tests/unit/principle/principle_write_tool_tests.rs"]
mod tests;
