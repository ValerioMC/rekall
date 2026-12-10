//! The tools of a project's knowledge base: reading what it is written from, how far its tasks have
//! been read, and proposing changes.

mod change_argument;
mod knowledge_base_text;
mod page_discussion_arguments;
mod propose_knowledge_tool;
mod propose_page_discussion_tool;
mod read_knowledge_tool;
mod read_page_discussion_tool;
mod scan_text;
mod task_sources_text;

pub use propose_knowledge_tool::ProposeKnowledgeTool;
pub use propose_page_discussion_tool::ProposePageDiscussionTool;
pub use read_knowledge_tool::ReadKnowledgeTool;
pub use read_page_discussion_tool::ReadPageDiscussionTool;
