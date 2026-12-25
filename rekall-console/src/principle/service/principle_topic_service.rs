use rekall_core::principle::{kept, kept_description, PrincipleStreamEvent};
use rekall_core::{in_read, in_write, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::principle_topic;
use rekall_store::repository::{self as repo, equals_ignore_case};
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::principle::{PrincipleTopicCommand, PrincipleTopicRecordView};

/// The one list of topics every principle is filed under. There is always at least one.
#[derive(Clone)]
pub struct PrincipleTopicService {
    ctx: Ctx,
}

impl PrincipleTopicService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn list(&self) -> Result<Vec<PrincipleTopicRecordView>> {
        in_read!(&self.ctx, |tx| views_in(&tx).await)
    }

    pub async fn create(&self, command: PrincipleTopicCommand) -> Result<PrincipleTopicRecordView> {
        in_write!(&self.ctx, |tx| {
            let now = self.ctx.now();
            let position = repo::principle_topic::last(tx.db()).await?.position + 1;
            let topic = principle_topic::Model {
                id: Id::random(),
                name: kept(command.name.as_deref()),
                hint: kept_description(command.hint.as_deref()),
                position,
                created_at: now,
                updated_at: now,
            };
            require_name_free(&tx, &topic.name, None).await?;
            topic.validate()?;
            topic.clone().into_active_model().insert(tx.db()).await?;
            tx.publish(PrincipleStreamEvent { project_id: None });
            Ok::<_, RekallError>(PrincipleTopicRecordView::of(topic))
        })
    }

    pub async fn update(&self, id: Id, command: PrincipleTopicCommand) -> Result<PrincipleTopicRecordView> {
        in_write!(&self.ctx, |tx| {
            let before = repo::principle_topic::require(tx.db(), id).await?;
            let after = edited(&before, &command);
            if after.name != before.name {
                require_name_free(&tx, &after.name, Some(id)).await?;
            }
            let changed = after != before;
            let saved = repo::update_if_changed(tx.db(), &before, after, self.ctx.now()).await?;
            if changed {
                tx.publish(PrincipleStreamEvent { project_id: None });
            }
            Ok::<_, RekallError>(PrincipleTopicRecordView::of(saved))
        })
    }

    /// `topic_ids` is the whole order, every topic once.
    pub async fn reorder(&self, topic_ids: Vec<Id>) -> Result<Vec<PrincipleTopicRecordView>> {
        in_write!(&self.ctx, |tx| {
            let topics = repo::principle_topic::list_in_order(tx.db()).await?;
            require_each_once(&topics, &topic_ids)?;
            let mut moved = false;
            for before in &topics {
                let position = topic_ids.iter().position(|id| *id == before.id).unwrap_or_default() as i32;
                let after = principle_topic::Model { position, ..before.clone() };
                moved |= after != *before;
                repo::update_if_changed(tx.db(), before, after, self.ctx.now()).await?;
            }
            if moved {
                tx.publish(PrincipleStreamEvent { project_id: None });
            }
            views_in(&tx).await
        })
    }

    /// The principles under it go to `move_to`, the projects' own included.
    pub async fn delete(&self, id: Id, move_to: Option<Id>) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            let topic = repo::principle_topic::require(tx.db(), id).await?;
            let target = target_in(&tx, &topic, move_to).await?;
            if repo::principle_topic::list_in_order(tx.db()).await?.len() == 1 {
                return Err(RekallError::conflict("The last topic cannot be deleted: a principle always has one."));
            }
            self.empty_in(&tx, &topic, target).await?;
            principle_topic::Entity::delete_by_id(topic.id).exec(tx.db()).await?;
            tx.publish(PrincipleStreamEvent { project_id: None });
            Ok::<_, RekallError>(())
        })
    }

    async fn empty_in(&self, tx: &Tx, topic: &principle_topic::Model, target: Option<Id>) -> Result<()> {
        let held = repo::principle::count_of_topic(tx.db(), topic.id).await?;
        match target {
            _ if held == 0 => Ok(()),
            Some(target) => repo::principle::move_to_topic(tx.db(), topic.id, target, self.ctx.now()).await,
            None => Err(RekallError::conflict(format!(
                "'{}' still holds {held} principle(s). Say which topic they move to.",
                topic.name
            ))),
        }
    }
}

async fn views_in(tx: &Tx) -> Result<Vec<PrincipleTopicRecordView>> {
    let topics = repo::principle_topic::list_in_order(tx.db()).await?;
    Ok(topics.into_iter().map(PrincipleTopicRecordView::of).collect())
}

async fn target_in(tx: &Tx, topic: &principle_topic::Model, move_to: Option<Id>) -> Result<Option<Id>> {
    let Some(move_to) = move_to else {
        return Ok(None);
    };
    if move_to == topic.id {
        return Err(RekallError::illegal("The principles of a deleted topic move to another one."));
    }
    Ok(Some(repo::principle_topic::require(tx.db(), move_to).await?.id))
}

fn edited(before: &principle_topic::Model, command: &PrincipleTopicCommand) -> principle_topic::Model {
    let mut after = before.clone();
    if let Some(name) = command.name.as_deref() {
        after.name = kept(Some(name));
    }
    if let Some(hint) = command.hint.as_deref() {
        after.hint = kept_description(Some(hint));
    }
    after
}

fn require_each_once(topics: &[principle_topic::Model], topic_ids: &[Id]) -> Result<()> {
    let every = topics.iter().all(|topic| topic_ids.contains(&topic.id));
    if !every || topic_ids.len() != topics.len() {
        return Err(RekallError::illegal("An order has to name every topic exactly once."));
    }
    Ok(())
}

async fn require_name_free(tx: &Tx, name: &str, except: Option<Id>) -> Result<()> {
    let topics = repo::principle_topic::list_in_order(tx.db()).await?;
    match topics.iter().find(|topic| Some(topic.id) != except && equals_ignore_case(&topic.name, name)) {
        Some(existing) => Err(RekallError::conflict(format!("A topic named '{}' already exists.", existing.name))),
        None => Ok(()),
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_topic_service_tests.rs"]
mod tests;
