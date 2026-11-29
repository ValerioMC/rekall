use serde::Serialize;

/// How far a project's executed tasks have been read into its knowledge base.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnowledgeCoverageView {
    pub executed: usize,
    pub covered: usize,
    pub due: usize,
}
