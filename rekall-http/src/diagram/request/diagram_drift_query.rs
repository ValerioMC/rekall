use serde::Deserialize;

/// Whose diagrams `GET /api/diagrams/drift` measures: one project's, or every diagram's.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DiagramDriftQuery {
    pub project_id: Option<String>,
}
