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
            .optional_string("language", "A shared language by name, or `General` for a rule that holds in any language; a missing language is created. Not with `anchors`.")
            .optional_string("framework", "A framework of that language by name; a missing one is created. Only beside `language`, never beside `General`.")
            .optional_string("description", "What a new language or framework is for, up to 500 characters; used only when one is created.")
            .optional_string("anchors", "`project:vega`, for a principle of that project alone. Not with `language`.")
            .required_string("topic", "What the rule is about: an existing topic by name, as `rekall_read_principles` lists them.")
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
        topic: args.required_string("topic")?,
        title: args.required_string("title")?,
        body_markdown: args.required_string("body")?,
        replace: args.flag("replace"),
    })
}

fn home_of(args: &Arguments) -> Result<PrincipleHome, ToolError> {
    let framework = args.optional_string("framework");
    match (args.optional_string("language"), args.optional_string("anchors")) {
        (Some(language), None) => Ok(PrincipleHome::Set { language, framework, description: args.optional_string("description") }),
        (None, _) if framework.is_some() => Err(ToolError::Failure("Pass `framework` only beside `language`.".into())),
        (None, Some(anchors)) => Ok(PrincipleHome::Project(AnchoredProject::from(&Anchor::parse_all(Some(&anchors))?)?.project)),
        _ => Err(ToolError::Failure("Pass exactly one of `language`, for a shared principle, and `anchors`, for a project's own.".into())),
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
    let PrincipleWritten { title, topic, body_characters, replaced, home } = written;
    let verb = if *replaced { "rewritten in" } else { "added to" };
    let reach = match home {
        PrincipleWrittenHome::General | PrincipleWrittenHome::Set { .. } => " A project receives it once a person takes it or chooses it in the console.",
        PrincipleWrittenHome::Project { .. } => " Every session of that project receives it from now on.",
    };
    format!("Principle \"{title}\" {verb} {}, under {topic} ({body_characters} characters).{reach}", place(home))
}

fn place(home: &PrincipleWrittenHome) -> String {
    match home {
        PrincipleWrittenHome::General => "General".to_string(),
        PrincipleWrittenHome::Set { language, framework: None, new_language, .. } => shelf_name("language", language, *new_language),
        PrincipleWrittenHome::Set { language, framework: Some(framework), new_language, new_framework } => {
            let language = if *new_language { format!("the new language \"{language}\"") } else { format!("\"{language}\"") };
            format!("{} of {language}", shelf_name("framework", framework, *new_framework))
        }
        PrincipleWrittenHome::Project { anchor } => format!("`{anchor}`"),
    }
}

fn shelf_name(level: &str, name: &str, created: bool) -> String {
    let new = if created { "new " } else { "" };
    format!("the {new}{level} \"{name}\"")
}

#[cfg(test)]
#[path = "../../tests/unit/principle/principle_write_tool_tests.rs"]
mod tests;
