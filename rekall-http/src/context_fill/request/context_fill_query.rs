use serde::Deserialize;

/// The task whose fills are read.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextFillQuery {
    pub task_id: Option<String>,
}

#[cfg(test)]
#[path = "../../../tests/unit/context_fill/request/context_fill_query_tests.rs"]
mod tests;
