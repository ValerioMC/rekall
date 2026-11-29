use std::collections::HashMap;

use rekall_kernel::{Id, Instant, Result};
use rekall_store::repository as repo;
use rekall_store::section_coordinate;
use sea_orm::ConnectionTrait;
use serde::Serialize;

/// A "Where to find it" entry as read, with the label of its connection and the code of the task
/// that added it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CoordinateView {
    pub id: Id,
    pub project_id: Id,
    pub section_id: Id,
    pub name: String,
    pub address: String,
    pub environment: String,
    pub note: String,
    pub project_connection_id: Option<Id>,
    pub connection_label: Option<String>,
    pub source_task_id: Option<Id>,
    pub source_task_code: Option<String>,
    pub position: i32,
    pub created_at: Instant,
    pub updated_at: Instant,
}

impl CoordinateView {
    /// The entries of one project, in the order given.
    pub async fn of_rows(db: &impl ConnectionTrait, project_id: Id, rows: Vec<section_coordinate::Model>) -> Result<Vec<Self>> {
        let connections: HashMap<Id, String> = repo::project_connection::list_of_project(db, project_id)
            .await?
            .into_iter()
            .map(|(binding, _)| (binding.id, binding.label))
            .collect();
        let mut views = Vec::with_capacity(rows.len());
        for row in rows {
            let source_task_code = match row.source_task_id {
                Some(task_id) => repo::task::find_by_id(db, task_id).await?.map(|task| task.code),
                None => None,
            };
            let connection_label = row.project_connection_id.and_then(|id| connections.get(&id).cloned());
            views.push(Self::of(row, connection_label, source_task_code));
        }
        Ok(views)
    }

    fn of(row: section_coordinate::Model, connection_label: Option<String>, source_task_code: Option<String>) -> Self {
        Self {
            id: row.id,
            project_id: row.project_id,
            section_id: row.section_id,
            name: row.name,
            address: row.address,
            environment: row.environment,
            note: row.note,
            project_connection_id: row.project_connection_id,
            connection_label,
            source_task_id: row.source_task_id,
            source_task_code,
            position: row.position,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}
