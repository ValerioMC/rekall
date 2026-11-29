//! The tools of a project's knowledge base: reading what it is written from, how far its tasks have
//! been read, and proposing changes.

mod change_argument;
mod knowledge_base_text;
mod propose_knowledge_tool;
mod read_knowledge_tool;
mod scan_text;
mod task_sources_text;

pub use propose_knowledge_tool::ProposeKnowledgeTool;
pub use read_knowledge_tool::ReadKnowledgeTool;
