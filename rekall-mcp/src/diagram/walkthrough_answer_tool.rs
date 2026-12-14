use async_trait::async_trait;
use rekall_core::diagram::{WalkthroughAnswer, WalkthroughNoteService, WalkthroughNoteView};
use rekall_kernel::Id;
use serde_json::Value;

use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Arguments};

/// Lets a session store its answer to a question asked about one walkthrough step. It cannot edit
/// or remove a note, nor write one of its own.
pub struct WalkthroughAnswerTool {
    notes: WalkthroughNoteService,
}

impl WalkthroughAnswerTool {
    pub fn new(notes: WalkthroughNoteService) -> Self {
        Self { notes }
    }
}

#[async_trait]
impl McpTool for WalkthroughAnswerTool {
    fn name(&self) -> &'static str {
        "rekall_walkthrough_answer"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::WALKTHROUGH_ANSWER
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string("diagram", "The full id of the diagram whose step was asked about, as `diagram:` named it.")
            .required_string("step", "The step, as `at:` named it: `#n` for message n of sheet 0, `s#n` for message n of sheet s.")
            .required_string("question", "The question that was asked, as it was written, up to 500 characters.")
            .required_string("answer", "The answer, in markdown, up to 8,000 characters, read by a person on that step.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let answer = WalkthroughAnswer {
            diagram_id: diagram_id(&args.required_string("diagram")?)?,
            step: args.required_string("step")?,
            question: args.required_string("question")?,
            answer: args.required_string("answer")?,
        };
        let stored = self.notes.answer(answer).await.map_err(|e| told(e, ""))?;
        Ok(report(&stored))
    }
}

fn diagram_id(text: &str) -> Result<Id, ToolError> {
    text.trim().parse::<Id>().map_err(|_| ToolError::Illegal(format!("'diagram' is {text:?}, not a diagram id: pass the full id `diagram:` named.")))
}

fn report(stored: &WalkthroughNoteView) -> String {
    format!("The answer is on step {}{} of diagram `{}`; the console shows it under that step now.", sheet_prefix(stored.sheet), stored.message, stored.diagram_id)
}

fn sheet_prefix(sheet: i32) -> String {
    if sheet == 0 {
        String::new()
    } else {
        sheet.to_string()
    }
}

#[cfg(test)]
#[path = "../../tests/unit/diagram/walkthrough_answer_tool_tests.rs"]
mod tests;
