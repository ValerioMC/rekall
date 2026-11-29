//! The tools of a project's knowledge base: reading what it is written from and proposing changes.

mod change_argument;
mod knowledge_base_text;
mod propose_knowledge_tool;
mod read_knowledge_tool;
mod task_sources_text;

pub use propose_knowledge_tool::ProposeKnowledgeTool;
pub use read_knowledge_tool::ReadKnowledgeTool;
