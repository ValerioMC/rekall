use rekall_core::principle::{clashing, kept, PrincipleStreamEvent};
use rekall_core::{in_write, Ctx, Tx};
use rekall_kernel::{Id, RekallError, Result};
use rekall_store::principle;
use rekall_store::repository as repo;
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel};

use crate::principle::{PrincipleCommand, PrincipleRecordView};

/// Writes one principle, whether a set owns it or a project does.
#[derive(Clone)]
pub struct PrincipleService {
    ctx: Ctx,
}

#[derive(Clone, Copy)]
enum Owner {
    Set(Id),
    Project(Id),
}

impl PrincipleService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn create_in_set(&self, set_id: Id, command: PrincipleCommand) -> Result<PrincipleRecordView> {
        in_write!(&self.ctx, |tx| {
            repo::principle_set::require(tx.db(), set_id).await?;
            self.insert_in(&mut tx, Owner::Set(set_id), command).await
        })
    }

    pub async fn create_in_project(&self, project_id: Id, command: PrincipleCommand) -> Result<PrincipleRecordView> {
        in_write!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            self.insert_in(&mut tx, Owner::Project(project_id), command).await
        })
    }

    pub async fn update(&self, id: Id, command: PrincipleCommand) -> Result<PrincipleRecordView> {
        in_write!(&self.ctx, |tx| {
            let before = repo::principle::require(tx.db(), id).await?;
            if let Some(topic_id) = command.topic_id {
                repo::principle_topic::require(tx.db(), topic_id).await?;
            }
            if let Some(set_id) = command.set_id {
                repo::principle_set::require(tx.db(), set_id).await?;
            }
            let after = edited(&before, command);
            if after.title != before.title || after.set_id != before.set_id {
                require_title_free(&tx, owner_of(&after), &after.title, Some(id)).await?;
            }
            let changed = after != before;
            let saved = repo::update_if_changed(tx.db(), &before, after, self.ctx.now()).await?;
            keep_reaching(&tx, &before, &saved).await?;
            if changed {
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

    async fn insert_in(&self, tx: &mut Tx, owner: Owner, command: PrincipleCommand) -> Result<PrincipleRecordView> {
        let (set_id, project_id) = match owner {
            Owner::Set(set_id) => (Some(set_id), None),
            Owner::Project(project_id) => (None, Some(project_id)),
        };
        let now = self.ctx.now();
        let principle = principle::Model {
            id: Id::random(),
            set_id,
            project_id,
            topic_id: required_topic(tx, command.topic_id).await?,
            title: kept(command.title.as_deref()),
            body_markdown: command.body_markdown.unwrap_or_default(),
            created_at: now,
            updated_at: now,
        };
        require_title_free(tx, Some(owner), &principle.title, None).await?;
        principle.validate()?;
        principle.clone().into_active_model().insert(tx.db()).await?;
        tx.publish(PrincipleStreamEvent { project_id });
        Ok(PrincipleRecordView::of(principle))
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

/// A project's own principle moved into the library stays in that project: it is picked when the
/// project does not take the target whole.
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

fn owner_of(principle: &principle::Model) -> Option<Owner> {
    principle.set_id.map(Owner::Set).or(principle.project_id.map(Owner::Project))
}

async fn require_title_free(tx: &Tx, owner: Option<Owner>, title: &str, except: Option<Id>) -> Result<()> {
    let owned = match owner {
        Some(Owner::Set(set_id)) => repo::principle::list_of_set(tx.db(), set_id).await?,
        Some(Owner::Project(project_id)) => repo::principle::list_of_project(tx.db(), project_id).await?,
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
