use async_trait::async_trait;
use rekall_core::knowledge::KnowledgePageDiscussionService;
use serde_json::{json, Value};

use super::page_discussion_arguments::{discussion_error, discussion_schema, discussion_target, required_text};
use crate::protocol::{McpTool, ToolError};
use crate::texts;
use crate::tool::Arguments;

pub struct ProposePageDiscussionTool {
    discussion: KnowledgePageDiscussionService,
}

impl ProposePageDiscussionTool {
    pub fn new(discussion: KnowledgePageDiscussionService) -> Self {
        Self { discussion }
    }
}

#[async_trait]
impl McpTool for ProposePageDiscussionTool {
    fn name(&self) -> &'static str {
        "rekall_propose_page_discussion"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::PROPOSE_PAGE_DISCUSSION
    }

    fn input_schema(&self) -> Value {
        discussion_schema()
            .required_string(
                "revision",
                "The opaque revision returned by rekall_read_page_discussion for this exact target.",
            )
            .required_string("markdown", "The full page markdown agreed with the developer.")
            .required_string("reason", "Why the revision should be accepted.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let (project, target) = discussion_target(&args)?;
        let revision = required_text(&args, "revision")?;
        let markdown = required_text(&args, "markdown")?;
        let reason = required_text(&args, "reason")?;
        let id = self
            .discussion
            .propose(&project, target, revision, markdown, reason)
            .await
            .map_err(discussion_error)?;
        Ok(json!({ "changeId": id }).to_string())
    }
}
