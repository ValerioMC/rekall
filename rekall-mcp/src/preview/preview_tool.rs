use async_trait::async_trait;
use rekall_core::preview::{PreviewService, PreviewSession};
use serde_json::Value;

use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};

/// Registers or stops a task's local frontend dev server with Rekall's live external-browser preview proxy.
pub struct PreviewTool {
    previews: PreviewService,
}

impl PreviewTool {
    pub fn new(previews: PreviewService) -> Self {
        Self { previews }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum PreviewAction {
    Start { url: String },
    Stop,
}

fn parse_action(args: &Arguments<'_>) -> Result<PreviewAction, ToolError> {
    let action = args.optional_string("action").unwrap_or_else(|| "start".to_string());
    match action.trim().to_ascii_lowercase().as_str() {
        "start" => {
            let url = args
                .optional_string("url")
                .ok_or_else(|| ToolError::Illegal("Parameter 'url' is required when starting a live preview.".into()))?;
            Ok(PreviewAction::Start { url })
        }
        "stop" => Ok(PreviewAction::Stop),
        other => Err(ToolError::Illegal(format!("Unknown preview action '{other}'. Use 'start' or 'stop'."))),
    }
}

fn started_report(session: &PreviewSession) -> String {
    format!(
        "Live preview started for `task:{}` targeting `{}`.\nProxy URL: {}\nThe user can open this URL in their external browser to inspect changes live and send element comments directly to this session.",
        session.task_code, session.target_url, session.proxy_url
    )
}

fn stopped_report(task_code: &str, stopped: Option<&PreviewSession>) -> String {
    match stopped {
        Some(session) => format!("Live preview stopped for `task:{}` (was `{}`).", session.task_code, session.target_url),
        None => format!("No live preview was running for `{task_code}`."),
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
            .required_string(
                "anchors",
                "The task to preview, e.g. `task:RV-311`. Labels, never titles, and it must name exactly one task.",
            )
            .optional_string(
                "action",
                "Either `start` (default) to start or update the preview proxy for `url`, or `stop` to close it.",
            )
            .optional_string(
                "url",
                "Required when `action` is `start`: the local dev server URL on loopback, e.g. `http://localhost:5173`.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = AnchoredTask::from(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        match parse_action(&args)? {
            PreviewAction::Start { url } => {
                let session = self
                    .previews
                    .start_for_task(target.project_label.as_deref(), &target.task_code, &url)
                    .await
                    .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
                Ok(started_report(&session))
            }
            PreviewAction::Stop => {
                let stopped = self
                    .previews
                    .stop_for_task(target.project_label.as_deref(), &target.task_code)
                    .await
                    .map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
                Ok(stopped_report(&target.task_code, stopped.as_ref()))
            }
        }
    }
}

#[cfg(test)]
#[path = "../../tests/unit/preview/preview_tool_tests.rs"]
mod tests;
