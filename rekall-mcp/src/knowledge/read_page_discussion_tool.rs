use async_trait::async_trait;
use rekall_core::knowledge::KnowledgePageDiscussionService;
use rekall_kernel::{InternalFailure, RekallError};
use serde_json::Value;

use super::page_discussion_arguments::{discussion_error, discussion_schema, discussion_target};
use crate::protocol::{McpTool, ToolError};
use crate::texts;
use crate::tool::Arguments;

pub struct ReadPageDiscussionTool {
    discussion: KnowledgePageDiscussionService,
}

impl ReadPageDiscussionTool {
    pub fn new(discussion: KnowledgePageDiscussionService) -> Self {
        Self { discussion }
    }
}

#[async_trait]
impl McpTool for ReadPageDiscussionTool {
    fn name(&self) -> &'static str {
        "rekall_read_page_discussion"
    }

    fn description(&self) -> &'static str {
        texts::READ_PAGE_DISCUSSION
    }

    fn input_schema(&self) -> Value {
        discussion_schema().build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let (project, target) = discussion_target(&Arguments::of(arguments))?;
        let source = self.discussion.read(&project, target).await.map_err(discussion_error)?;
        serde_json::to_string(&source).map_err(|error| RekallError::internal(InternalFailure::Encoding, error).into())
    }
}
