use async_trait::async_trait;
use rekall_core::preview::PreviewService;
use rekall_kernel::RekallError;
use serde::Deserialize;
use serde_json::Value;

use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, AnchoredTask, QUALIFY_WITH_PROJECT};

pub struct PreviewTool {
    previews: PreviewService,
}

impl PreviewTool {
    pub fn new(previews: PreviewService) -> Self {
        Self { previews }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PreviewArguments<'a> {
    anchors: &'a str,
    action: PreviewAction,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum PreviewAction {
    Prepare,
    Publish,
    Stop,
}

fn preview_failure(error: RekallError) -> ToolError {
    match error {
        RekallError::Conflict(message) => ToolError::Failure(message),
        other => told(other, QUALIFY_WITH_PROJECT),
    }
}

#[async_trait]
impl McpTool for PreviewTool {
    fn name(&self) -> &'static str {
        "rekall_preview"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::PREVIEW
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string("anchors", "Exactly one task anchor, e.g. `task:RV-313`.")
            .required_string("action", "Use `prepare`, `publish`, or `stop`.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let arguments = PreviewArguments::deserialize(arguments.unwrap_or(&Value::Null))
            .map_err(|error| ToolError::Illegal(format!("Invalid mockup arguments: {error}")))?;
        let anchors = Anchor::parse_all(Some(arguments.anchors))?;
        let target = AnchoredTask::from(&anchors)?;
        let project = target.project_label.as_deref();
        let code = &target.task_code;
        match arguments.action {
            PreviewAction::Prepare => {
                let paths = self
                    .previews
                    .prepare_for_task(project, code)
                    .await
                    .map_err(preview_failure)?;
                Ok(format!(
                    "Draft: `{}`\nShared assets: `{}`\nWrite `index.html` in the draft using HTML and CSS only (scripts, `on*` handlers, and `javascript:` URLs are refused; show states with radio buttons, `<details>`, or `:target`) and copy its local assets into the draft before publishing.",
                    paths.draft.display(), paths.shared.display(),
                ))
            }
            PreviewAction::Publish => {
                let session = self
                    .previews
                    .publish_for_task(project, code)
                    .await
                    .map_err(preview_failure)?;
                Ok(format!(
                    "Mockup revision `{}` is ready. Use **Open mockup** on `task:{}`.",
                    session.revision, session.task_code,
                ))
            }
            PreviewAction::Stop => {
                let stopped = self
                    .previews
                    .stop_for_task(project, code)
                    .await
                    .map_err(preview_failure)?;
                match stopped {
                    Some(session) => Ok(format!(
                        "Mockup review stopped for `task:{}`.",
                        session.task_code
                    )),
                    None => Ok(format!("No mockup is published for `task:{code}`.")),
                }
            }
        }
    }
}

#[cfg(test)]
#[path = "../../tests/unit/preview/preview_tool_tests.rs"]
mod tests;
