use rekall_core::principle::{clashing, kept, PrincipleStreamEvent};
use rekall_core::{in_write, Ctx, Tx};
use rekall_kernel::{Id, Instant, RekallError, Result};
use rekall_store::principle;
use rekall_store::repository as repo;
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::principle::model::principle_owner::PrincipleOwner;
use crate::principle::{PrincipleCommand, PrincipleRecordView};

/// Writes one principle, whether a set owns it or a project does.
#[derive(Clone)]
pub struct PrincipleService {
    ctx: Ctx,
}

impl PrincipleService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn create_in_set(&self, set_id: Id, command: PrincipleCommand) -> Result<PrincipleRecordView> {
        in_write!(&self.ctx, |tx| {
            repo::principle_set::require(tx.db(), set_id).await?;
            let created = self.insert_in(&tx, PrincipleOwner::Set(set_id), command, self.ctx.now()).await?;
            tx.publish(PrincipleStreamEvent { project_id: None });
            Ok::<_, RekallError>(PrincipleRecordView::of(created))
        })
    }

    pub async fn create_in_project(&self, project_id: Id, command: PrincipleCommand) -> Result<PrincipleRecordView> {
        in_write!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            let created = self.insert_in(&tx, PrincipleOwner::Project(project_id), command, self.ctx.now()).await?;
            tx.publish(PrincipleStreamEvent { project_id: Some(project_id) });
            Ok::<_, RekallError>(PrincipleRecordView::of(created))
        })
    }

    pub async fn update(&self, id: Id, command: PrincipleCommand) -> Result<PrincipleRecordView> {
        in_write!(&self.ctx, |tx| {
            let before = repo::principle::require(tx.db(), id).await?;
            let saved = self.update_in(&tx, &before, command).await?;
            if saved != before {
                tx.publish(PrincipleStreamEvent { project_id: saved.project_id });
            }
            Ok::<_, RekallError>(PrincipleRecordView::of(saved))
        })
    }

    /// Takes every project's pick of the principle with it.
    pub async fn delete(&self, id: Id) -> Result<()> {
        in_write!(&self.ctx, |tx| {
            let principle = repo::principle::require(tx.db(), id).await?;
            principle::Entity::delete_by_id(principle.id).exec(tx.db()).await?;
            tx.publish(PrincipleStreamEvent { project_id: principle.project_id });
            Ok::<_, RekallError>(())
        })
    }

    pub(in crate::principle) async fn update_in(&self, tx: &Tx, before: &principle::Model, command: PrincipleCommand) -> Result<principle::Model> {
        if let Some(topic_id) = command.topic_id {
            repo::principle_topic::require(tx.db(), topic_id).await?;
        }
        if let Some(set_id) = command.set_id {
            repo::principle_set::require(tx.db(), set_id).await?;
        }
        let after = edited(before, command);
        if after.title != before.title || after.set_id != before.set_id {
            require_title_free(tx, owner_of(&after), &after.title, Some(before.id)).await?;
        }
        let saved = repo::update_if_changed(tx.db(), before, after, self.ctx.now()).await?;
        keep_reaching(tx, before, &saved).await?;
        Ok(saved)
    }

    pub(in crate::principle) async fn insert_in(
        &self,
        tx: &Tx,
        owner: PrincipleOwner,
        command: PrincipleCommand,
        created_at: Instant,
    ) -> Result<principle::Model> {
        let (set_id, project_id) = match owner {
            PrincipleOwner::Set(set_id) => (Some(set_id), None),
            PrincipleOwner::Project(project_id) => (None, Some(project_id)),
        };
        let principle = principle::Model {
            id: Id::random(),
            set_id,
            project_id,
            topic_id: required_topic(tx, command.topic_id).await?,
            title: kept(command.title.as_deref()),
            body_markdown: command.body_markdown.unwrap_or_default(),
            created_at,
            updated_at: created_at,
        };
        require_title_free(tx, Some(owner), &principle.title, None).await?;
        principle.validate()?;
        principle.clone().into_active_model().insert(tx.db()).await?;
        Ok(principle)
    }
}

fn edited(before: &principle::Model, command: PrincipleCommand) -> principle::Model {
    let mut after = before.clone();
    if let Some(title) = command.title.as_deref() {
        after.title = kept(Some(title));
    }
    if let Some(body) = command.body_markdown {
        after.body_markdown = body;
    }
    if let Some(topic_id) = command.topic_id {
        after.topic_id = topic_id;
    }
    if let Some(set_id) = command.set_id {
        after.set_id = Some(set_id);
        after.project_id = None;
    }
    after
}

async fn required_topic(tx: &Tx, named: Option<Id>) -> Result<Id> {
    let Some(id) = named else {
        return Err(RekallError::illegal("A principle needs a topic."));
    };
    Ok(repo::principle_topic::require(tx.db(), id).await?.id)
}

async fn keep_reaching(tx: &Tx, before: &principle::Model, after: &principle::Model) -> Result<()> {
    let (Some(project_id), Some(set_id)) = (before.project_id, after.set_id) else {
        return Ok(());
    };
    if repo::project_principle_set::set_ids_of_project(tx.db(), project_id).await?.contains(&set_id) {
        return Ok(());
    }
    let mut picks = repo::project_principle::principle_ids_of_project(tx.db(), project_id).await?;
    picks.push(after.id);
    repo::project_principle::replace_of_project(tx.db(), project_id, &picks).await
}

fn owner_of(principle: &principle::Model) -> Option<PrincipleOwner> {
    principle.set_id.map(PrincipleOwner::Set).or(principle.project_id.map(PrincipleOwner::Project))
}

async fn require_title_free(tx: &Tx, owner: Option<PrincipleOwner>, title: &str, except: Option<Id>) -> Result<()> {
    let owned = match owner {
        Some(PrincipleOwner::Set(set_id)) => repo::principle::list_of_set(tx.db(), set_id).await?,
        Some(PrincipleOwner::Project(project_id)) => repo::principle::list_of_project(tx.db(), project_id).await?,
        None => Vec::new(),
    };
    match clashing(&owned, title, except) {
        Some(existing) => Err(RekallError::conflict(format!("A principle titled '{}' already exists there.", existing.title))),
        None => Ok(()),
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_service_tests.rs"]
mod tests;
