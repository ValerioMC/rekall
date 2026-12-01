use async_trait::async_trait;
use rekall_core::knowledge::{KnowledgeChangeView, KnowledgeProposal, KnowledgeProposalService, KnowledgeProposed, ProposedChange};
use serde::de::DeserializeOwned;
use serde_json::Value;

use super::change_argument::ChangeArgument;
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, Arguments, ProjectOrTask, QUALIFY_WITH_PROJECT};

/// Lets a session propose changes to a project's knowledge base. Each waits for a person: no page,
/// entry, blueprint or component changes.
pub struct ProposeKnowledgeTool {
    proposals: KnowledgeProposalService,
}

impl ProposeKnowledgeTool {
    pub fn new(proposals: KnowledgeProposalService) -> Self {
        Self { proposals }
    }
}

#[async_trait]
impl McpTool for ProposeKnowledgeTool {
    fn name(&self) -> &'static str {
        "rekall_propose_knowledge"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::PROPOSE_KNOWLEDGE
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The project, `project:vega`, or the task being worked, `task:RK-12`, whose code then joins the sources of every change.",
            )
            .optional_object_array(
                "changes",
                "The changes, a new page before the entries on it: `[{\"subject\":\"page\",\"action\":\"add\",\"title\":\"Monitoring\",\"area\":\"Operations\",\"body\":\"...\",\"reason\":\"...\"}]`.",
            )
            .optional_string_array("covered", "Codes of the project's tasks you have read for knowledge, even when they add nothing.")
            .optional_boolean("replace", "`true` puts each change in place of the one already waiting on the same record.")
            .optional_boolean("restructure", "`true` when the call is a restructure of what the project already says: its changes are kept together as one run a person can try, then keep or revert.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = ProjectOrTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let proposal = KnowledgeProposal {
            changes: changes_of(args.value("changes"))?,
            covered: list_of(args.value("covered"), "covered")?,
            replace: args.flag("replace"),
            restructure: args.flag("restructure"),
        };
        let hint = if target.task_code.is_some() { QUALIFY_WITH_PROJECT } else { "" };
        let proposed = self
            .proposals
            .propose(target.project.as_ref(), target.task_code.as_deref(), proposal)
            .await
            .map_err(|e| told(e, hint))?;
        Ok(report(&proposed))
    }
}

fn changes_of(argument: Option<&Value>) -> Result<Vec<ProposedChange>, ToolError> {
    list_of::<ChangeArgument>(argument, "changes")?.into_iter().map(ChangeArgument::into_change).collect()
}

/// A list argument, sent as JSON or as the text of it; absent reads as empty.
fn list_of<T: DeserializeOwned>(argument: Option<&Value>, name: &str) -> Result<Vec<T>, ToolError> {
    match argument {
        None => return Ok(Vec::new()),
        Some(Value::String(text)) => serde_json::from_str(text),
        Some(array) => serde_json::from_value(array.clone()),
    }
    .map_err(|error| ToolError::Illegal(format!("'{name}' is not the list expected: {error}")))
}

fn report(proposed: &KnowledgeProposed) -> String {
    let replaced = proposed.recorded.iter().filter(|one| one.replaced).count();
    let mut lines = vec![format!(
        "Nothing in the knowledge base of `{}` changed: a person accepts or rejects each change in the console.",
        proposed.project_anchor
    )];
    lines.push(format!("Recorded now: {}, {replaced} in place of a waiting one.", counted(proposed.recorded.len())));
    if !proposed.waiting.is_empty() {
        lines.push(format!("Waiting for review ({}):", proposed.waiting.len()));
        lines.extend(proposed.waiting.iter().map(|change| line_of(proposed, change)));
    }
    if !proposed.covered.is_empty() {
        lines.push(format!("Marked read: {}.", proposed.covered.join(", ")));
    }
    lines.join("\n")
}

fn counted(changes: usize) -> String {
    format!("{changes} change{}", if changes == 1 { "" } else { "s" })
}

fn line_of(proposed: &KnowledgeProposed, change: &KnowledgeChangeView) -> String {
    let from = if change.source_task_codes.is_empty() { String::new() } else { format!(", from {}", change.source_task_codes.join(", ")) };
    let new = if proposed.recorded.iter().any(|one| one.change.id == change.id) { " (this call)" } else { "" };
    format!("- {} {} \"{}\"{from}{new}", change.action.name().to_lowercase(), change.subject_word(), change.title)
}

#[cfg(test)]
#[path = "../../tests/unit/knowledge/propose_knowledge_tool_tests.rs"]
mod tests;
