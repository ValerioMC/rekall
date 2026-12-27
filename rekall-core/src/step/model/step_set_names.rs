use std::collections::HashSet;

use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{principle_set, task_principle_set};
use sea_orm::ConnectionTrait;

use crate::principle::{library_order, NamedSet};

#[derive(Clone, Debug, Default)]
pub struct StepSetNames {
    sets: Vec<principle_set::Model>,
    rows: Vec<task_principle_set::Model>,
}

impl StepSetNames {
    pub async fn of_task(db: &impl ConnectionTrait, task_id: Id) -> Result<Self> {
        Self::naming(db, repo::task_principle_set::list_of_task(db, task_id).await?).await
    }

    pub async fn of_every_task(db: &impl ConnectionTrait) -> Result<Self> {
        Self::naming(db, repo::task_principle_set::list_all(db).await?).await
    }

    async fn naming(db: &impl ConnectionTrait, rows: Vec<task_principle_set::Model>) -> Result<Self> {
        let sets = library_order(repo::principle_set::list_oldest_first(db).await?);
        Ok(Self { sets, rows })
    }

    pub fn of_step(&self, step_id: Id) -> Vec<String> {
        let named = self.named_for(Some(step_id));
        self.sets.iter().filter(|set| named.contains(&set.id)).map(|set| NamedSet::among(set, &self.sets).label()).collect()
    }

    pub fn named_for(&self, step_id: Option<Id>) -> HashSet<Id> {
        self.rows.iter().filter(|row| row.step_id == step_id).map(|row| row.set_id).collect()
    }

    pub fn sets(&self) -> &[principle_set::Model] {
        &self.sets
    }
}
