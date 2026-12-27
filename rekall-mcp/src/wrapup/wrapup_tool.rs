use async_trait::async_trait;
use rekall_core::wrapup::WrapupAuthor;
use rekall_core::commit::{AutoCommitService, PrincipleClaimService};
use rekall_core::{check::CheckExecutionService, wrapup::WrapupService};
use serde_json::Value;

use crate::check::admit;
use crate::tool::{told, told_with_conflict, Anchor, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;

/// Past this many words a wrapup is carrying history; the answer says so, the write still lands.
const WORDS_BEFORE_NUDGE: usize = 600;

pub struct WrapupTool {
    principles: PrincipleClaimService,
    checks: CheckExecutionService,
    auto_commit: AutoCommitService,
    wrapups: WrapupService,
}

impl WrapupTool {
    pub fn new(principles: PrincipleClaimService, checks: CheckExecutionService, auto_commit: AutoCommitService, wrapups: WrapupService) -> Self {
        Self { principles, checks, auto_commit, wrapups }
    }
}

#[async_trait]
impl McpTool for WrapupTool {
    fn name(&self) -> &'static str {
        "rekall_wrapup"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::WRAPUP
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The task to write to, e.g. `task:RK-12`. Labels, never titles. It has to name \
                 exactly one task; a `company:` anchor cannot.",
            )
            .required_string(
                "body",
                "The complete wrapup, in markdown. Replaces what was there. It explains the current \
                 state in plain words, one section per concept, and ends with `### For the next session` for commands, \
                 paths, traps and open work. It never says what changed in this session.",
            )
            .optional_string(
                "commit_message",
                "Only read on a task with no checklist whose project auto-commits: the commit message. First line a \
                 Conventional Commits subject (`feat: …`, `fix: …`), under 72 characters. Then a blank line and a body \
                 of two to five sentences on what the change does and why, in plain prose. No list of files.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = AnchoredTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let body = args.required_string("body")?;
        let commit_message = args.optional_string("commit_message");

        self.principles
            .require_loaded_for_wrapup(target.project_label.as_deref(), &target.task_code)
            .await
            .map_err(|e| told_with_conflict(e, QUALIFY_WITH_PROJECT))?;
        let report = self
            .checks
            .run_for_wrapup_claim(target.project_label.as_deref(), &target.task_code)
            .await
            .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
        let checks_passed = admit(report, texts::WRAPUP_LEFT_AS_IT_WAS)?;

        // The transport stamps the author: anything arriving over MCP was written by Claude.
        let (written, committed) = self
            .wrapups
            .write_claim_by_anchor(target.project_label.as_deref(), &target.task_code, &body, &self.auto_commit, commit_message.as_deref())
            .await
            .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;

        let mut out = format!(
            "{}`{}`.\n",
            if written.created { "Wrapup written for " } else { "Wrapup replaced for " },
            written.wrapup.anchor
        );
        if written.replaced == Some(WrapupAuthor::Hand) {
            out.push_str(
                "\nThe version you replaced had been edited by hand in the console. The previous text is kept in the \
                 task's Versions there. If that edit said something this one does not, tell them.\n",
            );
        }
        out.push_str(&format!("\nIt is what `/rk {}` will load from now on.", written.wrapup.anchor));
        if let Some(line) = checks_passed {
            out.push_str("\n\n");
            out.push_str(&line);
        }
        if let Some(nudge) = length_nudge(&body) {
            out.push_str("\n\n");
            out.push_str(&nudge);
        }

        if !committed.off() {
            out.push_str("\n\n");
            out.push_str(&committed.describe());
        }
        let accepted = self.wrapups.accept_claim_after_commit(written.wrapup.task_id, &committed).await?;
        if accepted {
            out.push_str("\n\n");
            out.push_str(texts::CLAIM_ACCEPTED);
        }
        Ok(out)
    }
}

fn length_nudge(body: &str) -> Option<String> {
    let words = body.split_whitespace().count();
    (words > WORDS_BEFORE_NUDGE).then(|| {
        format!(
            "It is {words} words, past the {WORDS_BEFORE_NUDGE} a wrapup should stay under. Rewrite it shorter: drop \
             working notes on what is finished, and move detail into a note with `rekall_note`."
        )
    })
}

#[cfg(test)]
#[path = "../../tests/unit/wrapup/wrapup_tool_tests.rs"]
mod tests;
