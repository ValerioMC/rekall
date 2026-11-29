use async_trait::async_trait;
use rekall_core::knowledge::{SessionKnowledgeWriteService, SessionWrite};
use rekall_core::note::OnTitleClash;
use rekall_core::section::{SectionDraft, SectionWritten};
use serde_json::Value;

use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, waiting_write_text, Anchor, Arguments, ProjectOrTask, QUALIFY_WITH_PROJECT};

/// Lets a session keep project-wide knowledge in a titled section of a project, out of every task
/// context. It adds a section, in the context it names, or with `replace` rewrites the body of the
/// one with that title; nothing can be renamed, moved or deleted. A project may keep it for review.
pub struct ProjectSectionTool {
    writes: SessionKnowledgeWriteService,
}

impl ProjectSectionTool {
    pub fn new(writes: SessionKnowledgeWriteService) -> Self {
        Self { writes }
    }
}

#[async_trait]
impl McpTool for ProjectSectionTool {
    fn name(&self) -> &'static str {
        "rekall_project_section"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::PROJECT_SECTION
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The project, `project:vega`, or the task being worked, `task:RK-12`: the section lands on its project. \
                 Labels, never titles, and it has to name exactly one.",
            )
            .required_string("title", "What the section is, short, like a heading.")
            .required_string("body", "The complete section, in markdown.")
            .optional_string(
                "context",
                "The context the section is kept in, by title (compared ignoring case); the project gets it if it has \
                 none by that title. Omitted, a new section goes in the project's first context. Ignored when `replace` \
                 rewrites a section that already exists: it stays where a person put it.",
            )
            .optional_boolean(
                "replace",
                "`true` rewrites the body of the section this project already has under the same title (compared \
                 ignoring case), or adds it if there is none. Omitted, a title the project already uses is refused. On a \
                 project that reviews writes it also takes the place of a change already waiting on that title.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = ProjectOrTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let title = args.required_string("title")?;
        let body = args.required_string("body")?;
        let context = args.optional_string("context");
        let on_clash = if args.flag("replace") { OnTitleClash::Replace } else { OnTitleClash::Refuse };
        let draft = SectionDraft { title: Some(&title), body: Some(&body), context: context.as_deref() };
        let hint = if target.task_code.is_some() { QUALIFY_WITH_PROJECT } else { "" };
        let outcome = self
            .writes
            .write_page(target.project.as_ref(), target.task_code.as_deref(), draft, on_clash)
            .await
            .map_err(|e| told(e, hint))?;
        Ok(match outcome {
            SessionWrite::Written(written) => report(&written),
            SessionWrite::Waiting(waiting) => waiting_write_text(&waiting),
        })
    }
}

fn report(written: &SectionWritten) -> String {
    let count = written.sections_on_project;
    let plural = if count == 1 { "" } else { "s" };
    if written.replaced {
        return format!(
            "Section \"{}\" on `{}` rewritten. The text it replaced is kept among the page's last 5 versions, which a person \
             restores in the console. The project has {count} section{plural}.",
            written.title, written.project_anchor
        );
    }
    format!(
        "Section \"{}\" written on `{}`, in the context \"{}\". The project has {count} section{plural}, shown beside its \
         blueprint in the console and loaded into no task context.",
        written.title, written.project_anchor, written.context_title
    )
}

#[cfg(test)]
#[path = "../../tests/unit/section/project_section_tool_tests.rs"]
mod tests;
